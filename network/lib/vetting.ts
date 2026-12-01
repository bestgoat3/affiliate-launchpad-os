import { fallbackAvatar } from './creator-profile';
import { normalizeSocials } from './socials';
import { q, one, tx } from './db';
import { sha256, randomToken, hashPassword } from './auth';
import { sendEmail, alertOwner } from './email';
import { getSetting, appUrl, cohortStatus } from './settings';
import { slugify, shortCode } from './tracking';

export const STAGES = ['started', 'applied', 'auto_scored', 'call_booked', 'call_done', 'approved', 'waitlisted', 'declined',
  'info_requested', 'invited', 'account_setup', 'onboarded', 'active'] as const;
export type Stage = typeof STAGES[number];

const DISPOSABLE = ['mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com',
  'trashmail.com', 'sharklasers.com', 'getnada.com', 'dispostable.com', 'throwawaymail.com', 'maildrop.cc', 'fakeinbox.com'];
export function isDisposable(email: string): boolean {
  const d = email.split('@')[1]?.toLowerCase() ?? '';
  return DISPOSABLE.some((x) => d === x || d.endsWith('.' + x));
}

export async function setStage(appId: string, stage: Stage, actor = 'system', note = ''): Promise<void> {
  await q(`update applications set stage=$2, updated_at=now() where id=$1`, [appId, stage]);
  await q(`insert into application_events(application_id, stage, note, actor) values ($1,$2,$3,$4)`, [appId, stage, note, actor]);
}

// ---------- scoring ----------
export interface Answers {
  socials?: { platform: string; handle: string; url?: string; followers?: number; avg_views?: number }[];
  niche?: string; audience_age?: string; audience_location?: string; interests?: string;
  content_styles?: string[]; experience?: string; networks_used?: string; offer_types?: string[];
  hours_per_week?: number; goal_90d?: string; why?: string; agreements?: Record<string, boolean>;
}

export async function scoreApplication(a: { email: string; phone: string; country: string; answers: Answers }, excludeId?: string) {
  const s = await getSetting<any>('scoring');
  const w = s.weights;
  const reasons: string[] = [];
  const flags: string[] = [];
  const socials = a.answers.socials ?? [];
  const followers = socials.reduce((t, x) => t + (Number(x.followers) || 0), 0);
  const views = socials.reduce((t, x) => t + (Number(x.avg_views) || 0), 0);

  const audiencePts = followers >= 100000 ? 1 : followers >= 25000 ? 0.8 : followers >= 5000 ? 0.55 : followers >= 1000 ? 0.3 : 0.1;
  reasons.push(`Audience ${followers.toLocaleString()} followers (${Math.round(audiencePts * w.audience)}/${w.audience})`);
  const er = followers ? views / followers : 0;
  const engPts = er >= 0.2 ? 1 : er >= 0.1 ? 0.75 : er >= 0.04 ? 0.5 : views > 0 ? 0.25 : 0;
  reasons.push(`Views vs followers ${(er * 100).toFixed(1)}% (${Math.round(engPts * w.engagement)}/${w.engagement})`);
  const nicheText = `${a.answers.niche ?? ''} ${a.answers.interests ?? ''}`.toLowerCase();
  const fit = (s.fit_niches as string[]).filter((n) => nicheText.includes(n));
  const fitPts = fit.length >= 2 ? 1 : fit.length === 1 ? 0.7 : 0.2;
  reasons.push(fit.length ? `Niche fits live offers: ${fit.join(', ')}` : 'Niche is not an obvious fit for the live finance offers');
  const exp = (a.answers.experience ?? '').toLowerCase();
  const expPts = /pro|advanced|years|full/.test(exp) ? 1 : /some|intermediate|few/.test(exp) ? 0.6 : 0.25;
  reasons.push(`Affiliate experience: ${a.answers.experience || 'none given'}`);
  const hours = Number(a.answers.hours_per_week) || 0;
  const comPts = hours >= 10 ? 1 : hours >= 5 ? 0.7 : hours >= 2 ? 0.4 : 0.1;
  reasons.push(`${hours} hours a week committed`);
  const fields = [a.phone, a.country, a.answers.niche, a.answers.why, a.answers.goal_90d, socials.length ? 'x' : '', (a.answers.content_styles ?? []).length ? 'x' : ''];
  const compPts = fields.filter(Boolean).length / fields.length;
  const score = Math.round(audiencePts * w.audience + engPts * w.engagement + fitPts * w.niche_fit + expPts * w.experience + comPts * w.commitment + compPts * w.completeness);

  if (isDisposable(a.email)) flags.push('Disposable email address');
  if ((s.banned_countries as string[]).map((c) => c.toLowerCase()).includes(a.country.toLowerCase())) flags.push(`Country not allowed: ${a.country}`);
  const banned = (s.banned_niches as string[]).filter((n) => nicheText.includes(n));
  if (banned.length) flags.push(`Banned niche: ${banned.join(', ')}`);
  if (socials.some((x) => Number(x.followers) > 0 && Number(x.avg_views) > Number(x.followers) * 5)) flags.push('Views far above followers. Check the profile');
  if (socials.length === 0) flags.push('No social profiles given');
  const handles = socials.map((x) => x.handle.toLowerCase().replace(/^@/, '')).filter(Boolean);
  const dups = await q(`select id, email from applications where id <> coalesce($4::uuid, '00000000-0000-0000-0000-000000000000') and stage <> 'started' and (lower(email)=lower($1) or (phone <> '' and phone=$2)
      or exists (select 1 from jsonb_array_elements(coalesce(answers->'socials','[]'::jsonb)) s where lower(trim(leading '@' from s->>'handle')) = any($3::text[])))`,
    [a.email, a.phone, handles, excludeId ?? null]);
  if (dups.length) flags.push('Possible duplicate applicant (same email, phone, or handle)');
  return { score: Math.max(0, Math.min(100, score)), reasons, flags };
}

// ---------- invites ----------
export async function createInvite(opts: { email: string; name: string; applicationId?: string | null; cutBps: number; tier: string; offerAccess?: string[] | null; createdBy?: string | null; kind?: 'approval' | 'admin'; profile?: Record<string, unknown> }): Promise<string> {
  const token = randomToken();
  await q(`update invites set revoked_at=now() where lower(email)=lower($1) and used_at is null and revoked_at is null`, [opts.email]);
  // Answers already given (an /apply application, or a previous invite's draft) carry over so nobody answers twice.
  const prior = await one<{ profile: any }>(`select profile from invites where lower(email)=lower($1) and profile <> '{}'::jsonb order by created_at desc limit 1`, [opts.email]);
  const kind = opts.kind ?? (opts.applicationId ? 'approval' : 'admin');
  await q(`insert into invites(email, name, token_hash, application_id, cut_bps, tier, offer_access, expires_at, created_by, kind, profile)
           values (lower($1),$2,$3,$4,$5,$6,$7, now() + interval '7 days',$8,$9,$10)`,
    [opts.email, opts.name, sha256(token), opts.applicationId ?? null, opts.cutBps, opts.tier, opts.offerAccess ? JSON.stringify(opts.offerAccess) : null, opts.createdBy ?? null,
      kind, JSON.stringify({ ...(prior?.profile ?? {}), ...(opts.profile ?? {}) })]);
  const url = `${appUrl()}/invite/${token}`;
  const expires = new Date(Date.now() + 7 * 86400_000).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  await sendEmail(kind === 'admin' ? 'creator_invite' : 'approved_invite', opts.email, { name: (opts.name || 'there').split(' ')[0], email: opts.email, invite_url: url, expires }, opts.applicationId ?? undefined);
  if (opts.applicationId) await setStage(opts.applicationId, 'invited');
  return url;
}

export type InviteCheck = { ok: true; invite: any } | { ok: false; reason: 'invalid' | 'expired' | 'revoked' | 'used' };
export async function checkInvite(token: string): Promise<InviteCheck> {
  const inv = await one(`select * from invites where token_hash=$1`, [sha256(token)]);
  if (!inv) return { ok: false, reason: 'invalid' };
  if (inv.revoked_at) return { ok: false, reason: 'revoked' };
  if (inv.used_at) return { ok: false, reason: 'used' };
  if (new Date(inv.expires_at) < new Date()) return { ok: false, reason: 'expired' };
  return { ok: true, invite: inv };
}

/** The only way a partner account can be created. */
export async function acceptInvite(token: string, opts: { email: string; password?: string; googleSub?: string; displayName: string }): Promise<{ userId: string; partnerId: string }> {
  const chk = await checkInvite(token);
  if (!chk.ok) throw new Error(`Invite ${chk.reason}`);
  const inv = chk.invite;
  if (inv.email.toLowerCase() !== opts.email.toLowerCase()) throw new Error('This invite is for a different email address');
  if (!opts.password && !opts.googleSub) throw new Error('Password required');
  return tx(async (t) => {
    const used = await t.query(`update invites set used_at=now() where id=$1 and used_at is null returning id`, [inv.id]);
    if (!used.length) throw new Error('Invite used');
    const existing = (await t.query(`select id from users where lower(email)=lower($1)`, [inv.email]))[0];
    if (existing) throw new Error('An account already exists for this email. Log in instead.');
    const user = (await t.query(`insert into users(email, name, password_hash, google_sub, role, email_verified_at) values (lower($1),$2,$3,$4,'partner',now()) returning id`,
      [inv.email, opts.displayName, opts.password ? hashPassword(opts.password) : null, opts.googleSub ?? null]))[0];
    if (inv.profile?.display_name) opts = { ...opts, displayName: String(inv.profile.display_name) };
    let base = slugify(opts.displayName) || 'partner';
    let slug = base;
    for (let i = 2; (await t.query(`select 1 from partners where slug=$1`, [slug])).length; i++) slug = `${base}${i}`;
    const prof = inv.profile ?? {};
    const socials = Array.isArray(prof.socials) ? prof.socials : [];
    const { socials: _s, photo: _ph, ...profileRest } = prof;
    const onboarding = prof.display_name ? { profile: { done_at: new Date().toISOString(), primary_platform: prof.primary_platform ?? '', from: 'invite' } } : {};
    const partner = (await t.query(`insert into partners(user_id, slug, display_name, email, status, cut_bps, tier, offer_access, socials, profile, onboarding)
      values ($1,$2,$3,lower($4),'onboarding',$5,$6,$7,$8,$9,$10) returning id`,
      [user.id, slug, opts.displayName, inv.email, inv.cut_bps, inv.tier, inv.offer_access ? JSON.stringify(inv.offer_access) : null,
        JSON.stringify(socials), JSON.stringify(profileRest), JSON.stringify({ ...onboarding, last_activity_at: new Date().toISOString(), step: 'agreement' })]))[0];
    // Photo: uploaded during the invite steps -> moves to the partner; otherwise the Instagram picture.
    const moved = (await t.query(`update avatars set key=$2, updated_at=now() where key=$1 returning key`, [`invite:${inv.id}`, `partner:${partner.id}`])).length > 0;
    if (prof.sms_opt_in === true) await t.query(`update partners set sms_opt_in=true where id=$1`, [partner.id]);
    const avatar = moved ? `/api/avatar/${partner.id}` : fallbackAvatar(socials);
    if (avatar) await t.query(`update partners set avatar_url=$2 where id=$1`, [partner.id, avatar]);
    await t.query(`update invites set progress = progress || jsonb_build_object('step','account_created','step_name','Account created'), last_activity_at=now() where id=$1`, [inv.id]);
    if (inv.application_id) {
      const appRow = (await t.query(`select answers from applications where id=$1`, [inv.application_id]))[0];
      // Socials typed in the invite steps win; otherwise use the ones from the application.
      const appSocials = normalizeSocials(appRow?.answers?.socials ?? []);
      if (!socials.length && appSocials.length) {
        await t.query(`update partners set socials=$2 where id=$1`, [partner.id, JSON.stringify(appSocials)]);
        if (!moved) {
          const fa = fallbackAvatar(appSocials as any);
          if (fa) await t.query(`update partners set avatar_url=$2 where id=$1 and avatar_url is null`, [partner.id, fa]);
        }
      }
      await t.query(`update applications set stage='account_setup', partner_id=$2, updated_at=now() where id=$1`, [inv.application_id, partner.id]);
      await t.query(`insert into application_events(application_id, stage) values ($1,'account_setup')`, [inv.application_id]);
    }
    return { userId: user.id, partnerId: partner.id };
  });
}

// ---------- decisions ----------
export async function approveApplication(appId: string, opts: { cutBps: number; tier: string; offerAccess?: string[] | null; actorId?: string; override?: boolean }): Promise<{ invited: boolean; waitlisted: boolean }> {
  const app = await one(`select * from applications where id=$1`, [appId]);
  if (!app) throw new Error('Application not found');
  const { cap, filled } = await cohortStatus();
  if (filled >= cap && !opts.override) {
    await waitlistApplication(appId, 'Cohort full');
    return { invited: false, waitlisted: true };
  }
  await setStage(appId, 'approved', opts.actorId ?? 'admin');
  await createInvite({ email: app.email, name: app.name, applicationId: appId, cutBps: opts.cutBps, tier: opts.tier, offerAccess: opts.offerAccess, createdBy: opts.actorId });
  return { invited: true, waitlisted: false };
}

export async function waitlistApplication(appId: string, note = ''): Promise<void> {
  const app = await one(`select * from applications where id=$1`, [appId]);
  if (!app) return;
  await setStage(appId, 'waitlisted', 'admin', note);
  await sendEmail('waitlisted', app.email, { name: app.name || 'there' }, appId);
}

export async function declineApplication(appId: string, reason?: string): Promise<void> {
  const app = await one(`select * from applications where id=$1`, [appId]);
  if (!app) return;
  await setStage(appId, 'declined', 'admin');
  await sendEmail('declined', app.email, { name: app.name || 'there', reason_block: reason ? `\n\n${reason}` : '' }, appId);
}

export async function requestInfo(appId: string, message: string): Promise<void> {
  const app = await one(`select * from applications where id=$1`, [appId]);
  if (!app) return;
  await setStage(appId, 'info_requested', 'admin', message);
  await sendEmail('info_requested', app.email, { name: app.name || 'there', message }, appId);
}

export async function submitApplication(appId: string): Promise<{ score: number; flags: string[] }> {
  const app = await one(`select * from applications where id=$1`, [appId]);
  if (!app) throw new Error('not found');
  const r = await scoreApplication({ email: app.email, phone: app.phone, country: app.country, answers: app.answers }, appId);
  await q(`update applications set score=$2, score_reasons=$3, flags=$4, submitted_at=coalesce(submitted_at, now()), updated_at=now() where id=$1`,
    [appId, r.score, JSON.stringify(r.reasons), JSON.stringify(r.flags)]);
  if (app.stage === 'started') {
    await setStage(appId, 'applied');
    await setStage(appId, 'auto_scored', 'system', `Score ${r.score}`);
    await sendEmail('application_received', app.email, { name: app.name || 'there', booking_url: `${appUrl()}/apply/book?t=${encodeURIComponent(app.resume_token)}` }, appId);
    await alertOwner(`New application: ${app.name} (score ${r.score})`, `${app.name} <${app.email}> applied. Flags: ${r.flags.join('; ') || 'none'}.`);
  }
  return r;
}

/** Calendly webhook: invitee.created / invitee.canceled / invitee_no_show.created */
export async function handleBooking(evt: { event: string; email: string; startTime?: string; eventUri?: string; appId?: string | null }): Promise<string | null> {
  const app = evt.appId
    ? await one(`select * from applications where id=$1`, [evt.appId])
    : await one(`select * from applications where lower(email)=lower($1) order by created_at desc limit 1`, [evt.email]);
  if (!app) return null;
  if (evt.event === 'invitee.created') {
    await q(`update applications set call_at=$2, call_event_uri=$3, updated_at=now() where id=$1`, [app.id, evt.startTime ?? null, evt.eventUri ?? null]);
    if (['applied', 'auto_scored', 'info_requested', 'call_booked', 'started'].includes(app.stage)) await setStage(app.id, 'call_booked', 'calendly');
    const when = evt.startTime ? new Date(evt.startTime).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }) + ' PT' : 'your booked time';
    await sendEmail('booking_confirmed', app.email, { name: app.name, call_time: when }, app.id);
    await alertOwner(`Call booked: ${app.name}`, `${app.name} booked a call for ${when}. Score ${app.score ?? '-'}.`);
  } else if (evt.event === 'invitee.canceled') {
    await q(`update applications set call_at=null, updated_at=now() where id=$1`, [app.id]);
    if (app.stage === 'call_booked') await setStage(app.id, 'auto_scored', 'calendly', 'Call canceled');
  } else if (evt.event === 'invitee_no_show.created') {
    await sendEmail('no_show_rebook', app.email, { name: app.name, booking_url: `${appUrl()}/apply/book?t=${encodeURIComponent(app.resume_token)}` }, app.id);
    await q(`insert into application_events(application_id, stage, note, actor) values ($1,$2,'No-show','calendly')`, [app.id, app.stage]);
  }
  return app.id;
}

export async function newApplication(email: string, fastTrackCode?: string | null): Promise<{ id: string; resume_token: string }> {
  const token = randomToken(18);
  let code: string | null = null;
  if (fastTrackCode) {
    const c = await one(`update invite_codes set uses = uses + 1 where code=$1 and active and uses < max_uses returning code`, [fastTrackCode]);
    code = c?.code ?? null;
  }
  const r = (await q<{ id: string; resume_token: string }>(`insert into applications(email, resume_token, fast_track_code) values (lower($1),$2,$3) returning id, resume_token`, [email, token, code]))[0];
  await q(`insert into application_events(application_id, stage) values ($1,'started')`, [r.id]);
  return r;
}

export function newInviteCode(): string { return shortCode().toUpperCase(); }
