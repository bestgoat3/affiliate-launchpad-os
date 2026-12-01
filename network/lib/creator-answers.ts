import { one, q } from './db';
import { QUIZ } from './quiz';
import { PLATFORMS } from './creator-profile';

// Everything a creator has told us, in one admin-only record (never exposed to partner routes).
export type Field = { label: string; value: string };
export type Section = { title: string; fields: Field[] };

const v = (x: unknown): string => {
  if (x == null || x === '') return '';
  if (Array.isArray(x)) return x.map(v).filter(Boolean).join(', ');
  if (typeof x === 'boolean') return x ? 'Yes' : 'No';
  if (typeof x === 'object') return JSON.stringify(x);
  return String(x);
};
const when = (x: unknown) => (x ? new Date(String(x)).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }) + ' PT' : '');
const platform = (id: string) => PLATFORMS.find((p) => p.id === String(id).toLowerCase())?.label ?? id;
const sec = (title: string, pairs: [string, unknown][]): Section => ({ title, fields: pairs.map(([label, x]) => ({ label, value: v(x) })).filter((f) => f.value) });

/** Build the record from a partner id and/or application id (either is enough). */
export async function creatorRecord(opts: { partnerId?: string; applicationId?: string }): Promise<{ name: string; email: string; sections: Section[] } | null> {
  const p = opts.partnerId ? await one(`select * from partners where id=$1`, [opts.partnerId]) : null;
  const app = opts.applicationId ? await one(`select * from applications where id=$1`, [opts.applicationId])
    : p ? await one(`select * from applications where partner_id=$1 or lower(email)=lower($2) order by created_at desc limit 1`, [p.id, p.email]) : null;
  const email = p?.email ?? app?.email;
  if (!email) return null;
  const inv = await one(`select * from invites where lower(email)=lower($1) order by created_at desc limit 1`, [email]);
  const sections: Section[] = [];

  if (app) {
    const a = app.answers ?? {};
    sections.push(sec('Application', [
      ['Stage', app.stage], ['Submitted', when(app.submitted_at)], ['Score', app.score != null ? `${app.score} / 100` : ''],
      ['Score reasons', app.score_reasons], ['Flags', app.flags], ['Name', app.name], ['Email', app.email], ['Phone', app.phone],
      ['Location', [app.state, app.country].filter(Boolean).join(', ')], ['Fast-track code', app.fast_track_code],
      ['Niche', a.niche], ['Audience age', a.audience_age], ['Audience location', a.audience_location], ['Interests', a.interests],
      ['Content styles', a.content_styles], ['Affiliate experience', a.experience], ['Networks used', a.networks_used], ['Offer types', a.offer_types],
      ['Hours per week', a.hours_per_week], ['90-day goal', a.goal_90d], ['Why them', a.why],
      ['Agreements at apply', a.agreements ? Object.entries(a.agreements).filter(([, ok]) => ok).map(([k]) => k) : ''],
      ['Call time', when(app.call_at)], ['Call notes', app.notes], ['Call checklist', app.checklist ? Object.keys(app.checklist).filter((k) => app.checklist[k]) : ''],
    ]));
    const apSocials = (a.socials ?? []) as any[];
    if (apSocials.length) sections.push(sec('Application platforms', apSocials.map((s) => [platform(s.platform), `@${String(s.handle ?? '').replace(/^@/, '')} · ${s.followers ?? '?'} followers · ${s.avg_views ?? '?'} avg views${s.url ? ` · ${s.url}` : ''}`])));
  }

  const prof = p?.profile && Object.keys(p.profile).length ? p.profile : inv?.profile ?? {};
  if (Object.keys(prof).length) {
    sections.push(sec(p ? 'Onboarding profile' : 'Onboarding profile (in progress)', [
      ['Legal name', prof.legal_name], ['Display name', prof.display_name ?? p?.display_name], ['Phone', prof.phone],
      ['Location', [prof.state, prof.country].filter(Boolean).join(', ')], ['Primary platform', prof.primary_platform ? platform(prof.primary_platform) : ''],
      ['Niche', prof.niche], ['Audience age', prof.audience_age], ['Audience location', prof.audience_location], ['Interests', prof.interests],
      ['Content styles', prof.content_styles], ['Affiliate experience', prof.experience], ['Networks used', prof.networks_used],
      ['Offer categories', prof.offer_categories], ['Hours per week', prof.hours_per_week], ['90-day goal', prof.goal_90d], ['Photo', prof.photo],
    ]));
  }
  const socials = ((p?.socials?.length ? p.socials : prof.socials) ?? []) as any[];
  if (socials.length) sections.push(sec('Platforms', socials.map((s) => [platform(s.platform), `@${s.handle} · ${s.followers ?? '?'} followers · ${s.avg_views ?? '?'} avg views · ${s.url}`])));

  if (p) {
    const ob = p.onboarding ?? {};
    sections.push(sec('Account', [
      ['Status', p.status], ['Partner link slug', p.slug], ['Cut', `${p.cut_bps / 100}%`], ['Tier', p.tier], ['Joined', when(p.created_at)],
      ['Photo', p.avatar_url], ['Leaderboard opt-in', p.leaderboard_opt_in], ['Compliance status', p.compliance_status],
      ['Onboarding completed', when(ob.completed_at)], ['Last onboarding activity', when(ob.last_activity_at)],
    ]));
    sections.push(sec('Partner agreement (e-signature)', [
      ['Signed name', ob.agreement?.signed_name], ['Signed at', when(ob.agreement?.signed_at)], ['IP hash', ob.agreement?.ip_hash], ['Agreement version', ob.agreement?.version],
    ]));
    const attempts = (ob.quiz_attempts ?? []) as any[];
    const quizFields: [string, unknown][] = [['Passed', when(ob.quiz?.passed_at)], ['Score', ob.quiz ? `${ob.quiz.score} / ${QUIZ.length}` : ''], ['Attempts', attempts.length || '']];
    const final = (ob.quiz?.answers ?? attempts[attempts.length - 1]?.answers ?? []) as number[];
    QUIZ.forEach((x, i) => { if (final[i] != null) quizFields.push([`Q${i + 1}. ${x.q}`, `${x.options[final[i]] ?? '?'}${final[i] === x.a ? ' ✓' : ' ✗'}`]); });
    sections.push(sec('Compliance check', quizFields));
    sections.push(sec('Payout and tax (hosted, no bank data stored)', [
      ['Payout setup', ob.payout ? `${ob.payout.status} · ${when(ob.payout.at)}` : 'not started'], ['Tax form', ob.tax ? `${ob.tax.status} · ${when(ob.tax.at)}` : 'not started'],
    ]));
    const picked = (ob.picked_offers ?? []) as string[];
    if (picked.length) {
      const names = await q<{ name: string }>(`select name from offers where id = any($1::uuid[])`, [picked]);
      sections.push(sec('First offers picked', [['Offers', names.map((n) => n.name)]]));
    }
  }
  if (inv) {
    sections.push(sec('Invite', [
      ['Type', inv.kind === 'admin' ? 'Direct invite' : 'Approved application'], ['Sent', when(inv.created_at)], ['Expires', when(inv.expires_at)],
      ['Used', when(inv.used_at)], ['Revoked', when(inv.revoked_at)], ['Last step', inv.progress?.step_name], ['Last activity', when(inv.last_activity_at)],
    ]));
  }
  return { name: p?.display_name ?? app?.name ?? email, email, sections: sections.filter((s) => s.fields.length) };
}

export function recordToCsv(r: { name: string; email: string; sections: Section[] }): string {
  const esc = (s: string) => (/[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s);
  const lines = ['section,field,value'];
  for (const s of r.sections) for (const f of s.fields) lines.push([s.title, f.label, f.value].map(esc).join(','));
  return lines.join('\n') + '\n';
}
