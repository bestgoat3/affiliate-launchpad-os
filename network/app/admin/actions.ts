'use server';
import { ensureLinksForOffer } from '@/lib/autolinks';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { q, one } from '@/lib/db';
import { requireAdmin, audit } from '@/lib/auth';
import { approveApplication, waitlistApplication, declineApplication, requestInfo, createInvite, setStage, newInviteCode, STAGES, type Stage } from '@/lib/vetting';
import { setSetting, getSetting } from '@/lib/settings';
import { parseDollars, CUT_OPTIONS_BPS } from '@/lib/money';
import { recordPayout, ingestConversion, assignConversion, setConversionStatusById } from '@/lib/ledger';
import { importConversionsCsv, reconcile } from '@/lib/jobs';
import { clearLinkCache } from '@/lib/tracking';
import { sendEmail } from '@/lib/email';
import { createResetToken, sendResetEmail } from '@/lib/password-reset';
import { ownerNameLeak, looksLikePersonalLandingPage } from '@/lib/guard';
import { seedDemo, wipeDemo } from '@/lib/demo';

const s = (fd: FormData, k: string, max = 2000) => String(fd.get(k) ?? '').trim().slice(0, max);
const bps = (v: string) => { const n = Number(v); if (!Number.isInteger(n) || n < 0 || n > 10000) throw new Error('bad cut'); return n; };
const back = (fd: FormData, fallback: string) => { const r = s(fd, 'back'); return r.startsWith('/admin') ? r : fallback; };

// ---------- applications ----------
export async function decideApplication(fd: FormData) {
  const admin = await requireAdmin();
  const ids = fd.getAll('id').map(String).filter(Boolean);
  const decision = s(fd, 'decision');
  const cut = bps(s(fd, 'cut_bps') || String(await getSetting<number>('default_cut_bps')));
  const tier = s(fd, 'tier') || 'Associate';
  const offerAccess = fd.getAll('offer_access').map(String).filter(Boolean);
  const override = fd.get('override') === 'on';
  for (const id of ids) {
    if (decision === 'approve') await approveApplication(id, { cutBps: cut, tier, offerAccess: offerAccess.length ? offerAccess : null, actorId: admin.id, override });
    else if (decision === 'waitlist') await waitlistApplication(id);
    else if (decision === 'decline') await declineApplication(id, s(fd, 'reason') || undefined);
    else if (decision === 'info') await requestInfo(id, s(fd, 'message') || 'Could you share a link to your best-performing post and your audience location breakdown?');
    else if (decision === 'call_done') await setStage(id, 'call_done', admin.email);
    else if (STAGES.includes(decision as Stage)) await setStage(id, decision as Stage, admin.email);
    await audit(admin, `application.${decision}`, id, { cut, tier });
  }
  revalidatePath('/admin/applications');
  redirect(back(fd, '/admin/applications'));
}

export async function saveApplicationNotes(fd: FormData) {
  const admin = await requireAdmin();
  const id = s(fd, 'id');
  const checklist = Object.fromEntries(fd.getAll('check').map((k) => [String(k), true]));
  await q(`update applications set notes=$2, checklist=$3, updated_at=now() where id=$1`, [id, s(fd, 'notes', 5000), JSON.stringify(checklist)]);
  await audit(admin, 'application.notes', id);
  revalidatePath(`/admin/applications/${id}`);
}

export async function addCreator(fd: FormData) {
  const admin = await requireAdmin();
  const email = s(fd, 'email', 200).toLowerCase();
  const backTo = s(fd, 'back', 100).startsWith('/admin/') ? s(fd, 'back', 100) : '/admin/applications?tab=invites';
  const sep = backTo.includes('?') ? '&' : '?';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect(`${backTo}${sep}error=email`);
  if (await one(`select 1 from users where email=$1`, [email])) redirect(`${backTo}${sep}error=exists`);
  const offers = fd.getAll('offers').map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 50);
  const name = s(fd, 'name', 120);
  const url = await createInvite({ email, name, cutBps: bps(s(fd, 'cut_bps') || '3000'), tier: s(fd, 'tier', 40) || 'Associate', offerAccess: offers.length ? offers : null, createdBy: admin.id, kind: 'admin' });
  await audit(admin, 'invite.creator', email, { cut_bps: s(fd, 'cut_bps'), offers: offers.length });
  // The link is shown once (we only store its hash) so it can be pasted into a DM.
  redirect(`${backTo}${sep}invited=${encodeURIComponent(email)}&link=${encodeURIComponent(url)}`);
}

export async function resendInvite(fd: FormData) {
  const admin = await requireAdmin();
  const inv = await one(`select * from invites where id=$1`, [s(fd, 'id')]);
  // An old or replaced invite for someone who already has an account must not re-email them or move their application back.
  if (inv && (inv.used_at || await one(`select 1 from users where lower(email)=lower($1)`, [inv.email]))) {
    const to = back(fd, '/admin/applications');
    redirect(`${to}${to.includes('?') ? '&' : '?'}error=exists`);
  }
  let url = '';
  if (inv) {
    url = await createInvite({ email: inv.email, name: inv.name, applicationId: inv.application_id, cutBps: inv.cut_bps, tier: inv.tier, offerAccess: inv.offer_access, createdBy: admin.id, kind: inv.kind === 'admin' ? 'admin' : 'approval' });
    await audit(admin, 'invite.resend', inv.email);
  }
  revalidatePath('/admin/applications');
  const to = back(fd, '/admin/applications');
  redirect(url ? `${to}${to.includes('?') ? '&' : '?'}invited=${encodeURIComponent(inv?.email ?? "")}&link=${encodeURIComponent(url)}` : to);
}

export async function revokeInvite(fd: FormData) {
  const admin = await requireAdmin();
  const inv = await one(`update invites set revoked_at=now() where id=$1 and used_at is null returning email`, [s(fd, 'id')]);
  await audit(admin, 'invite.revoke', inv?.email ?? '');
  revalidatePath('/admin/applications');
  redirect(back(fd, '/admin/applications'));
}

export async function createInviteCode(fd: FormData) {
  const admin = await requireAdmin();
  const code = newInviteCode();
  await q(`insert into invite_codes(code, label, max_uses) values ($1,$2,$3)`, [code, s(fd, 'label', 80), Math.max(1, Math.min(500, Number(s(fd, 'max_uses')) || 25))]);
  await audit(admin, 'invite_code.create', code);
  revalidatePath('/admin/applications');
}

// ---------- partners ----------
export async function updatePartner(fd: FormData) {
  const admin = await requireAdmin();
  const id = s(fd, 'id');
  const op = s(fd, 'op');
  const p = await one(`select * from partners where id=$1`, [id]);
  if (!p) redirect('/admin/partners');
  if (op === 'cut') {
    const v = bps(s(fd, 'cut_bps'));
    if (!(CUT_OPTIONS_BPS as readonly number[]).includes(v) && fd.get('custom') !== 'on') throw new Error('cut must be 10%, 25% or 30%');
    await q(`update partners set cut_bps=$2 where id=$1`, [id, v]);
  } else if (op === 'override') {
    const offerId = s(fd, 'offer_id');
    if (s(fd, 'cut_bps') === '') await q(`delete from partner_offer_rates where partner_id=$1 and offer_id=$2`, [id, offerId]);
    else await q(`insert into partner_offer_rates(partner_id, offer_id, cut_bps) values ($1,$2,$3) on conflict (partner_id, offer_id) do update set cut_bps=excluded.cut_bps`, [id, offerId, bps(s(fd, 'cut_bps'))]);
  } else if (op === 'pause' || op === 'reactivate' || op === 'remove') {
    // Reactivate only brings back a paused or removed partner; it must never skip onboarding (agreement, tax, quiz).
    if (op === 'reactivate' && p.status !== 'paused' && p.status !== 'removed') redirect(`/admin/partners/${id}`);
    const status = op === 'pause' ? 'paused' : op === 'remove' ? 'removed' : 'active';
    await q(`update partners set status=$2 where id=$1`, [id, status]);
    if (op === 'pause' && !p.is_demo) await sendEmail('paused', p.email, { name: p.display_name, reason: s(fd, 'reason') || 'a quality or compliance question' }, id);
    if (op === 'remove') await q(`delete from sessions where user_id=$1`, [p.user_id]);
    clearLinkCache();
  } else if (op === 'notes') {
    await q(`update partners set notes=$2, compliance_status=$3 where id=$1`, [id, s(fd, 'notes', 5000), s(fd, 'compliance_status', 40) || 'ok']);
  } else if (op === 'sms') {
    await q(`update partners set sms_opt_in=$2 where id=$1`, [id, fd.get('sms_opt_in') === 'on']);
  } else if (op === 'tier') {
    await q(`update partners set tier=$2 where id=$1`, [id, s(fd, 'tier', 40)]);
  } else if (op === 'access') {
    const all = fd.get('all_offers') === 'on';
    await q(`update partners set offer_access=$2 where id=$1`, [id, all ? null : JSON.stringify(fd.getAll('offer_access').map(String))]);
    clearLinkCache();
  }
  await audit(admin, `partner.${op}`, id, Object.fromEntries(Array.from(fd.entries()).filter(([k]) => !k.startsWith('$')).map(([k, v]) => [k, String(v).slice(0, 200)])));
  revalidatePath(`/admin/partners/${id}`);
  redirect(`/admin/partners/${id}?saved=1`);
}

/**
 * Admin "Reset password": makes a fresh single-use reset link (60 minutes; older links stop working), emails it to
 * the partner's login email, and shows it once on the partner page so the owner can also send it by DM.
 * Existing sessions end only when the partner actually sets the new password.
 */
export async function resetPartnerPassword(fd: FormData) {
  const admin = await requireAdmin();
  const id = s(fd, 'id');
  if (!/^[0-9a-f-]{36}$/.test(id)) redirect('/admin/partners');
  const p = await one(`select p.id, p.status, p.display_name, u.id user_id, u.email, u.name from partners p left join users u on u.id=p.user_id where p.id=$1`, [id]);
  if (!p) redirect('/admin/partners');
  if (!p.user_id) redirect(`/admin/partners/${id}?pwreset_error=no-login`);
  if (p.status === 'removed') redirect(`/admin/partners/${id}?pwreset_error=removed`);
  const url = await createResetToken(p.user_id, admin.id);
  let emailed = true;
  try { await sendResetEmail({ id: p.user_id, email: p.email, name: p.name ?? p.display_name }, url); } catch { emailed = false; }
  await audit(admin, 'partner.password_reset', id, { email: p.email, emailed });
  // The link is shown once (only its hash is stored), like invite links, so it can be pasted into a DM.
  redirect(`/admin/partners/${id}?pwreset=${emailed ? 'sent' : 'unsent'}&pwreset_link=${encodeURIComponent(url)}#password-reset`);
}

// ---------- offers ----------
export async function saveOffer(fd: FormData) {
  const admin = await requireAdmin();
  const id = s(fd, 'id');
  const url = s(fd, 'destination_url', 2000);
  if (url) { try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw 0; } catch { redirect(`/admin/offers?edit=${id}&error=url`); } }
  const tokens = await getSetting<string[]>('owner_name_tokens');
  const leak = ownerNameLeak(url, tokens ?? []);
  if ((leak.length || looksLikePersonalLandingPage(url)) && fd.get('confirm_leak') !== 'on') redirect(`/admin/offers?edit=${id}&error=leak`);
  let gross: number, lo: number | null = null, hi: number | null = null;
  try {
    gross = parseDollars(s(fd, 'gross') || '0');
    if (s(fd, 'epc_low')) lo = parseDollars(s(fd, 'epc_low'));
    if (s(fd, 'epc_high')) hi = parseDollars(s(fd, 'epc_high'));
  } catch { redirect(`/admin/offers?edit=${id}&error=money`); }
  const lines = (k: string) => JSON.stringify(s(fd, k, 5000).split('\n').map((x) => x.trim()).filter(Boolean));
  // A new destination must be re-confirmed as a direct brand link (money.com links can show the owner's name).
  await q(`update offers set link_safe = null, link_check = null where id=$1 and destination_url is distinct from $2`, [id, url]);
  await q(`update offers set name=$2, vertical=$3, payout_type=$4, gross_payout_cents=$5, payout_is_estimate=$6, destination_url=$7,
      visible=$8, featured=$9, conversion_event=$10, key_points=$11::jsonb, hooks=$12::jsonb, rules=$13, disclosure=$14, network_campaign=$15,
      epc_low_cents=$16, epc_high_cents=$17, monthly_cap=$18, best_traffic=$19::jsonb, banned_traffic=$20::jsonb,
      network_status=$21 where id=$1`,
    [id, s(fd, 'name', 120), s(fd, 'vertical', 60), s(fd, 'payout_type', 30), gross!, fd.get('estimate') === 'on', url,
      fd.get('visible') === 'on' && url !== '', fd.get('featured') === 'on', s(fd, 'conversion_event', 500), lines('key_points'), lines('hooks'),
      s(fd, 'rules', 2000), s(fd, 'disclosure', 500), s(fd, 'network_campaign', 120) || null, lo, hi, Number(s(fd, 'monthly_cap')) || null, lines('best_traffic'), lines('banned_traffic'),
      s(fd, 'network_status') === 'request' ? 'request' : 'live']);
  clearLinkCache();
  // New or re-enabled offer: every active partner with access gets their default links automatically.
  const linked = await ensureLinksForOffer(id);
  // Creators who asked for this offer are told the moment it goes live (once each).
  const { notifyOfferLive } = await import('@/lib/offer-access');
  const notified = await notifyOfferLive(id);
  await audit(admin, 'offer.save', id, { gross: gross!, url_set: !!url, leak_ack: leak.length > 0, partners_linked: linked, requesters_notified: notified, network_status: s(fd, 'network_status') || 'live' });
  redirect('/admin/offers?saved=1');
}

/** Follow the offer's link server-side and look for the owner's name on the final page (one real network click). */
export async function checkOfferLink(fd: FormData) {
  const admin = await requireAdmin();
  const id = s(fd, 'id');
  const o = await one<{ destination_url: string }>(`select destination_url from offers where id=$1`, [id]);
  if (!o?.destination_url) redirect('/admin/offers?error=nolink');
  const { checkDestination } = await import('@/lib/link-check');
  const tokens = (await getSetting<string[]>('owner_name_tokens')) ?? [];
  const r = await checkDestination(o!.destination_url, tokens);
  await q(`update offers set link_check=$2::jsonb where id=$1`, [id, JSON.stringify(r)]);
  await audit(admin, 'offer.link_check', id, { safe: r.safe, hits: r.hits, final_host: (() => { try { return new URL(r.final_url).host; } catch { return ''; } })() });
  redirect(`/admin/offers?checked=${id}#review`);
}

/** Owner confirms the destination is a direct brand link that never shows their name. */
export async function confirmOfferLink(fd: FormData) {
  const admin = await requireAdmin();
  const id = s(fd, 'id');
  const safe = s(fd, 'safe') !== 'no';
  await q(`update offers set link_safe=$2 where id=$1`, [id, safe]);
  clearLinkCache();
  if (safe) await ensureLinksForOffer(id);
  await audit(admin, safe ? 'offer.link_confirmed' : 'offer.link_blocked', id, {});
  redirect('/admin/offers?saved=1#review');
}

// ---------- payouts & conversions ----------
export async function markPaid(fd: FormData) {
  const admin = await requireAdmin();
  const r = await recordPayout(s(fd, 'partner_id'), s(fd, 'reference', 120), admin.id);
  await audit(admin, 'payout.mark_paid', s(fd, 'partner_id'), { amount: r?.amount ?? 0, reference: s(fd, 'reference', 120) });
  revalidatePath('/admin/payouts');
  redirect(`/admin/payouts?${r ? 'paid=' + r.amount : 'nothing=1'}`);
}

export async function setConversionStatus(fd: FormData) {
  const admin = await requireAdmin();
  const status = s(fd, 'status');
  if (['pending', 'approved', 'reversed'].includes(status)) await setConversionStatusById(s(fd, 'id'), status as any);
  await audit(admin, 'conversion.status', s(fd, 'id'), { status });
  redirect(back(fd, '/admin/sync'));
}

export async function approveAllPending(fd: FormData) {
  const admin = await requireAdmin();
  const before = s(fd, 'before'); // approve everything that occurred before this date (e.g. matching an AdsByMoney invoice)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(before)) redirect('/admin/sync?error=date');
  const rows = await q(`select id from conversions where status='pending' and not is_demo and occurred_at < (($1::date)::timestamp at time zone report_tz())`, [before]);
  for (const r of rows) await setConversionStatusById(r.id, 'approved');
  await audit(admin, 'conversion.approve_batch', before, { count: rows.length });
  redirect(`/admin/sync?approved=${rows.length}`);
}

export async function manualConversion(fd: FormData) {
  const admin = await requireAdmin();
  let gross: number;
  try { gross = parseDollars(s(fd, 'gross')); } catch { redirect('/admin/sync?error=money'); }
  const r = await ingestConversion({ source: 'manual', partnerId: s(fd, 'partner_id'), offerId: s(fd, 'offer_id'), externalId: s(fd, 'txid') || `manual-${Date.now()}`, status: (s(fd, 'status') || 'pending') as any, grossCents: gross!, raw: { note: s(fd, 'note', 500), by: admin.email } });
  await audit(admin, 'conversion.manual', r.conversionId ?? '', { gross: gross! });
  redirect('/admin/sync?manual=1');
}

export async function importCsv(fd: FormData) {
  const admin = await requireAdmin();
  const f = fd.get('file');
  const text = f && typeof f !== 'string' ? await f.text() : s(fd, 'csv', 2_000_000);
  if (!text || text.length > 5_000_000) redirect('/admin/sync?error=csv');
  const day = s(fd, 'report_date', 10);
  const r = await importConversionsCsv(text, /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined);
  await audit(admin, 'sync.csv_import', '', { mode: r.mode, rows: r.rows, created: r.created, mismatches: r.mismatches.length });
  redirect(`/admin/sync?import=${encodeURIComponent(JSON.stringify({ mode: r.mode, rows: r.rows, created: r.created, updated: r.updated, matched: r.matched, mismatches: r.mismatches.length, partnerGaps: r.partnerGaps.length, unattributedCents: r.unattributedCents, errors: r.errors.slice(0, 3) }))}`);
}

export async function runReconcile(fd: FormData) {
  const admin = await requireAdmin();
  let theirs: number;
  try { theirs = parseDollars(s(fd, 'theirs_gross')); } catch { redirect('/admin/sync?error=money'); }
  const r = await reconcile(s(fd, 'from'), s(fd, 'to'), Number(s(fd, 'theirs_conversions')) || 0, theirs!);
  await audit(admin, 'sync.reconcile', `${s(fd, 'from')}..${s(fd, 'to')}`, r);
  redirect('/admin/sync?reconciled=1');
}

export async function resolveFlag(fd: FormData) {
  const admin = await requireAdmin();
  const status = s(fd, 'status') === 'confirmed' ? 'confirmed' : 'cleared';
  const f = await one(`update fraud_flags set status=$2 where id=$1 returning *`, [s(fd, 'id'), status]);
  if (status === 'confirmed' && f?.partner_id && fd.get('pause') === 'on') {
    const p = await one(`update partners set status='paused' where id=$1 returning email, display_name, is_demo`, [f.partner_id]);
    if (p && !p.is_demo) await sendEmail('paused', p.email, { name: p.display_name, reason: 'a traffic quality flag' });
    clearLinkCache();
  }
  await audit(admin, `flag.${status}`, s(fd, 'id'));
  redirect('/admin/sync');
}

export async function assignUnattributed(fd: FormData) {
  const admin = await requireAdmin();
  await assignConversion(s(fd, 'conversion_id'), s(fd, 'partner_id'), s(fd, 'offer_id'));
  await audit(admin, 'conversion.assign', s(fd, 'conversion_id'), { partner: s(fd, 'partner_id') });
  redirect('/admin/sync?assigned=1');
}

// ---------- settings, emails, demo ----------
/** The validator's message travels in a short-lived httpOnly cookie, never in the URL, so a link cannot put its own text in the banner. */
async function settingsErrorFlash(message: string) {
  const { cookies } = await import('next/headers');
  (await cookies()).set('settings_err', message.slice(0, 200), { path: '/admin/settings', maxAge: 120, httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' });
}
export async function saveSettings(fd: FormData) {
  const admin = await requireAdmin();
  // Validate the structured sections first so a mistake there saves nothing (no half-saved settings).
  const { parseTiersForm, parseScoringForm } = await import('@/lib/settings-form');
  const tiers = fd.has('tiers_present') ? parseTiersForm(fd) : null;
  if (tiers && !tiers.ok) { await settingsErrorFlash(tiers.message); redirect('/admin/settings?error=tiers'); }
  const scoring = fd.has('scoring_present') ? parseScoringForm(fd, (await getSetting<Record<string, unknown>>('scoring')) ?? {}) : null;
  if (scoring && !scoring.ok) { await settingsErrorFlash(scoring.message); redirect('/admin/settings?error=scoring'); }
  const tpl = s(fd, 'subid_template', 300);
  if (!tpl.includes('{click_id}')) redirect('/admin/settings?error=subid');
  const tz = s(fd, 'report_timezone', 60);
  if (tz) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { redirect('/admin/settings?error=tz'); } }
  if (fd.has('booking_tz') && !(await import('@/lib/booking/tz')).isValidTz(s(fd, 'booking_tz', 60))) redirect('/admin/settings?error=tz');
  if (fd.has('booking_tz')) {
    // Hours the booking engine cannot read would otherwise be dropped and the day saved as closed, with no message.
    const { DAY_KEYS } = await import('@/lib/booking/slots');
    const ok = (t: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t); return !!m && +m[1] <= 24 && +m[2] < 60; };
    const bad = DAY_KEYS.flatMap((d) => s(fd, `booking_day_${d}`, 200).split(',').map((x) => x.trim()).filter(Boolean)
      .filter((x) => { const p = x.split(/\s*[-\u2013\u2014]\s*/); return p.length !== 2 || !ok(p[0]) || !ok(p[1]); })
      .map((x) => `${d.toUpperCase()}: ${x}`));
    if (bad.length) redirect(`/admin/settings?error=hours&msg=${encodeURIComponent(`These booking hours were not understood: ${bad.join(', ')}. Use 24-hour times like 10:00-18:00.`.slice(0, 200))}`);
  }
  const brand = await getSetting<any>('brand');
  const name = s(fd, 'brand_name', 60) || brand.name;
  const domain = s(fd, 'brand_domain', 120).toLowerCase() || brand.domain;
  await setSetting('brand', { ...brand, name, domain, link_host: s(fd, 'link_host', 120) || `go.${domain}`, support_email: s(fd, 'support_email', 200) || `partners@${domain}`, pending_choice: false });
  await setSetting('legal_entity', s(fd, 'legal_entity', 200));
  await setSetting('legal_address', s(fd, 'legal_address', 300));
  await setSetting('cohort_cap', Math.max(0, Math.min(100000, Number(s(fd, 'cohort_cap')) || 0)));
  if (fd.has('booking_tz')) {
    const { normalizeBookingSettings, DAY_KEYS } = await import('@/lib/booking/slots');
    const { isValidTz } = await import('@/lib/booking/tz');
    const tzv = s(fd, 'booking_tz', 60);
    if (!isValidTz(tzv)) redirect('/admin/settings?error=tz');
    const availability: Record<string, { start: string; end: string }[]> = {};
    for (const d of DAY_KEYS) availability[d] = s(fd, `booking_day_${d}`, 200).split(',').map((x) => x.trim()).filter(Boolean)
      .map((x) => { const [a, b] = x.split(/[-\u2013\u2014]/).map((y) => y.trim()); return { start: a, end: b }; }).filter((r) => r.start && r.end);
    const meeting = s(fd, 'booking_meeting', 300);
    const ics = s(fd, 'booking_ics', 1000);
    await setSetting('booking', normalizeBookingSettings({
      timezone: tzv, availability: availability as any, slot_minutes: Number(s(fd, 'booking_slot')), buffer_minutes: Number(s(fd, 'booking_buffer')),
      min_notice_hours: Number(s(fd, 'booking_notice')), window_days: Number(s(fd, 'booking_window')),
      meeting_link: /^https:\/\//.test(meeting) ? meeting : '', owner_calendar_email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s(fd, 'booking_owner_email', 200)) ? s(fd, 'booking_owner_email', 200).toLowerCase() : '',
      busy_ics_url: /^https:\/\//.test(ics) ? ics : '',
    }));
  }
  if (fd.has('cx_present')) {
    // Creator experience: first-week gate, Start-here duration, coaching calls.
    await setSetting('creator_experience', {
      onboarding_gate: fd.get('cx_gate') === 'on', welcome_days: Number(s(fd, 'cx_welcome_days')) || 7,
      coaching_enabled: fd.get('cx_coaching') === 'on', coaching_slot_minutes: Number(s(fd, 'cx_coaching_slot')) || 30,
      coaching_notice_hours: Number(s(fd, 'cx_coaching_notice')) || 12,
    });
  }
  await setSetting('default_cut_bps', bps(s(fd, 'default_cut_bps') || '3000'));
  await setSetting('subid_template', tpl);
  await setSetting('postback_default_status', s(fd, 'postback_default_status') === 'approved' ? 'approved' : 'pending');
  await setSetting('revenue_posting', s(fd, 'revenue_posting') === 'instant' ? 'instant' : 'next_day');
  if (tz) await setSetting('report_timezone', tz);
  await setSetting('owner_name_tokens', s(fd, 'owner_name_tokens', 300).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean));
  if (tiers?.ok) await setSetting('tiers', tiers.value);
  if (scoring?.ok) await setSetting('scoring', scoring.value);
  await setSetting('alerts', { slack_webhook_url: s(fd, 'slack_webhook_url', 500), daily_digest: true });
  await audit(admin, 'settings.save', '', { brand: name, tiers: tiers?.ok ? tiers.value.length : undefined, scoring_weights: scoring?.ok ? scoring.value.weights : undefined });
  revalidatePath('/', 'layout');
  redirect('/admin/settings?saved=1');
}

export async function saveTemplate(fd: FormData) {
  const admin = await requireAdmin();
  await q(`update email_templates set subject=$2, body=$3, updated_at=now() where key=$1`, [s(fd, 'key', 60), s(fd, 'subject', 300), s(fd, 'body', 10000)]);
  await audit(admin, 'email_template.save', s(fd, 'key', 60));
  redirect(`/admin/emails?tab=templates&saved=${s(fd, 'key', 60)}`);
}

export async function sendTestEmail(fd: FormData) {
  const admin = await requireAdmin();
  const key = s(fd, 'key', 60);
  // Sample values for every variable the default templates use, so a test looks like the real email (button URLs must be non-empty).
  const id = await sendEmail(key, admin.email, {
    name: 'Test Partner', email: admin.email, invite_url: '#', url: '#', call_time: 'Tomorrow, 10:00 AM PT', net: '$490', offer: 'Business Registration',
    days: '7', month: 'November', pending: '$0', approved: '$0', paid: '$0', reason: 'a review', message: 'Example question', clicks: '120', conversions: '3',
    expires: 'in 7 days', new_apps: '2', calls_today: '1', waiting: '3', top_partner: 'Jordan', sync: 'ok', title: 'Test alert',
    duration: '15', meeting_line: 'Google Meet (link in the invite)', gcal_url: '#', manage_url: '#', creator_page: '#',
    links: '1. Business Registration: #', count: '2', reason_block: '', action: 'Booked', action_lower: 'booked', score: '78',
    audience: '35k Instagram', niche: 'personal finance', note: 'Example note', admin_url: '#', when: 'tomorrow', week: 'this week',
    stats: '120 clicks · 3 conversions', report: 'All good', platforms: 'TikTok, YouTube', insights_url: '#', goal: 'Reach $1k/month', blockers: 'Time',
  });
  await audit(admin, 'email.test', key);
  // Only claim "sent" when the provider accepted it; otherwise open the log entry, which shows 'failed' or 'logged'.
  const row = await one<{ status: string }>(`select status from emails where id=$1`, [id]);
  redirect(row?.status === 'sent' ? `/admin/emails?tested=${encodeURIComponent(key)}` : `/admin/emails/${id}`);
}

export async function demoAction(fd: FormData) {
  const admin = await requireAdmin();
  if (s(fd, 'op') === 'wipe') await wipeDemo(); else await seedDemo();
  await audit(admin, `demo.${s(fd, 'op') || 'seed'}`);
  revalidatePath('/admin', 'layout');
  redirect(s(fd, 'op') === 'wipe' ? '/admin?view=real' : '/admin?view=demo');
}

// One action per decision button (the clicked button's name/value is not reliably sent with server actions).
const withDecision = (d: string) => async (fd: FormData) => { fd.set('decision', d); return decideApplication(fd); };
export async function decideApprove(fd: FormData) { return withDecision('approve')(fd); }
export async function decideWaitlist(fd: FormData) { return withDecision('waitlist')(fd); }
export async function decideDecline(fd: FormData) { return withDecision('decline')(fd); }
export async function decideInfo(fd: FormData) { return withDecision('info')(fd); }
export async function decideCallDone(fd: FormData) { return withDecision('call_done')(fd); }
export async function clearFlag(fd: FormData) { fd.set('status', 'cleared'); return resolveFlag(fd); }
export async function confirmFlag(fd: FormData) { fd.set('status', 'confirmed'); return resolveFlag(fd); }

export async function savePartnerSocials(fd: FormData) {
  const admin = await requireAdmin();
  const id = s(fd, 'id');
  const { socialsFromForm } = await import('@/lib/socials');
  const socials = socialsFromForm(fd);
  const { cleanAvatarUrl } = await import('@/lib/creator-page');
  await q(`update partners set socials=$2, avatar_url=$3 where id=$1`, [id, JSON.stringify(socials), cleanAvatarUrl(s(fd, 'avatar_url', 500))]);
  await audit(admin, 'partner.socials', id, { count: socials.length });
  revalidatePath(`/admin/partners/${id}`);
}

export async function bookingOutcome(fd: FormData) {
  const admin = await requireAdmin();
  const { setBookingOutcome } = await import('@/lib/booking/service');
  const outcome = s(fd, 'outcome') === 'no_show' ? 'no_show' : 'done';
  await setBookingOutcome(s(fd, 'booking_id'), outcome, admin.email);
  await audit(admin, `booking.${outcome}`, s(fd, 'booking_id'));
  revalidatePath('/admin/applications');
  redirect(s(fd, 'back', 200) || '/admin/applications');
}


// ---------- offer companies, logos, access requests ----------
function moneyOrNull(v: string): number | null {
  const t = v.trim(); if (!t) return null;
  return parseDollars(t);
}
function pctOrNull(v: string): number | null {
  const t = v.trim().replace('%', ''); if (!t) return null;
  const n = Number(t); if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error('pct');
  return n;
}

export async function saveCompany(fd: FormData) {
  const admin = await requireAdmin();
  const id = s(fd, 'id'); const offerId = s(fd, 'offer_id');
  let gross: number | null, pct: number | null;
  try { gross = moneyOrNull(s(fd, 'gross')); pct = pctOrNull(s(fd, 'pct')); } catch { redirect(`/admin/offers?edit=${offerId}&error=money`); }
  const domain = s(fd, 'domain', 120).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  await q(`update offer_companies set company=$2, domain=$3, action=$4, gross_payout_cents=$5, revshare_pct=$6, visible=$7, featured=$8,
      source='admin', edited_at=now() where id=$1 and offer_id=$9`,
    [id, s(fd, 'company', 120), domain, s(fd, 'action', 120), gross!, pct!, fd.get('visible') === 'on', fd.get('featured') === 'on', offerId]);
  await audit(admin, 'offer_company.save', id, { offer: offerId, gross: gross!, pct: pct! });
  revalidatePath('/admin/offers');
  redirect(`/admin/offers?edit=${offerId}&saved=1#companies`);
}

export async function addCompany(fd: FormData) {
  const admin = await requireAdmin();
  const offerId = s(fd, 'offer_id');
  let gross: number | null, pct: number | null;
  try { gross = moneyOrNull(s(fd, 'gross')); pct = pctOrNull(s(fd, 'pct')); } catch { redirect(`/admin/offers?edit=${offerId}&error=money`); }
  const company = s(fd, 'company', 120);
  if (!company) redirect(`/admin/offers?edit=${offerId}`);
  const domain = s(fd, 'domain', 120).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  await q(`insert into offer_companies (offer_id, company, domain, action, gross_payout_cents, revshare_pct, sort, source, edited_at)
      values ($1,$2,$3,$4,$5,$6,999,'admin',now()) on conflict (offer_id, company, action) do nothing`,
    [offerId, company, domain, s(fd, 'action', 120), gross!, pct!]);
  await audit(admin, 'offer_company.add', offerId, { company, gross: gross!, pct: pct! });
  revalidatePath('/admin/offers');
  redirect(`/admin/offers?edit=${offerId}&saved=1#companies`);
}

export async function deleteCompany(fd: FormData) {
  const admin = await requireAdmin();
  const offerId = s(fd, 'offer_id');
  // Hidden rather than deleted so a later sheet re-seed can't silently bring it back.
  await q(`update offer_companies set visible=false, source='admin', edited_at=now() where id=$1 and offer_id=$2`, [s(fd, 'id'), offerId]);
  await audit(admin, 'offer_company.remove', s(fd, 'id'), { offer: offerId });
  redirect(`/admin/offers?edit=${offerId}&saved=1#companies`);
}

export async function uploadLogo(fd: FormData) {
  const admin = await requireAdmin();
  const offerId = s(fd, 'offer_id');
  const file = fd.get('logo');
  if (!(file instanceof File) || !file.size) redirect(`/admin/offers?edit=${offerId}&error=logo`);
  try {
    const { saveUploadedLogo } = await import('@/lib/logo-fetch');
    const d = await saveUploadedLogo(s(fd, 'domain', 120), new Uint8Array(await (file as File).arrayBuffer()));
    await audit(admin, 'logo.upload', d, {});
  } catch { redirect(`/admin/offers?edit=${offerId}&error=logo`); }
  redirect(`/admin/offers?edit=${offerId}&saved=1#companies`);
}

export async function refreshLogos(fd: FormData) {
  const admin = await requireAdmin();
  await q(`update company_logos set fetched_at = 'epoch' where status <> 'ok'`);
  const { warmLogos } = await import('@/lib/logo-fetch');
  void warmLogos(500).catch(() => undefined); // background: never block the admin page
  await audit(admin, 'logo.refresh', '', {});
  redirect(back(fd, '/admin/offers?logos=1'));
}

export async function markOfferApplied(fd: FormData) {
  const admin = await requireAdmin();
  const { markRequestsApplied } = await import('@/lib/offer-access');
  await markRequestsApplied(s(fd, 'offer_id'));
  await audit(admin, 'offer_request.applied', s(fd, 'offer_id'), {});
  redirect('/admin/requests?applied=1');
}
