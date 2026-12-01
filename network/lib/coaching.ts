import crypto from 'node:crypto';
import { q, one, tx, asPartner } from './db';
import { brand, appUrl } from './settings';
import { sendEmail, alertOwner } from './email';
import { fmt } from './money';
import { getBookingSettings, busyIntervals } from './booking/service';
import { generateSlots, type BookingSettings, type Slot } from './booking/slots';
import { buildIcs, googleCalendarUrl } from './booking/ics';
import { fmtInTz, isValidTz } from './booking/tz';
import { creatorExperience, patchXp } from './welcome';

// 1:1 growth calls for active creators. Uses the same availability and the same bookings table as application
// calls (so the owner is never double-booked), with its own call length and notice from Admin → Settings.

export interface CoachingRow {
  id: string; partner_id: string; starts_at: string; ends_at: string; status: string; ics_uid: string; sequence: number;
  attendee_tz: string | null; note: string; phone: string; questionnaire: any;
}

export interface Questionnaire { goal: string; platforms: string[]; blockers: string; monthly_target: string; stats?: CoachingStats }
export interface CoachingStats { clicks: number; conversions: number; net_cents: number; top_offer: string | null; top_source: string | null }

export async function coachingSettings(): Promise<BookingSettings> {
  const [s, cx] = await Promise.all([getBookingSettings(), creatorExperience()]);
  return { ...s, slot_minutes: cx.coaching_slot_minutes, min_notice_hours: cx.coaching_notice_hours };
}

export async function coachingSlots(now = new Date(), excludeId?: string): Promise<{ settings: BookingSettings; slots: Slot[] }> {
  const s = await coachingSettings();
  const to = new Date(now.getTime() + (s.window_days + 1) * 86400_000);
  return { settings: s, slots: generateSlots(s, now, await busyIntervals(s, now, to, excludeId)) };
}

export async function liveCoaching(partnerId: string): Promise<CoachingRow | null> {
  // Close out calls that have already ended, so a past call is not shown as live or "rescheduled"
  // (and does not block a new booking through the one-live-coaching unique index).
  await q(`update bookings set status='done', updated_at=now() where partner_id=$1 and kind='coaching' and status='booked' and ends_at <= now()`, [partnerId]);
  return one<CoachingRow>(`select * from bookings where partner_id=$1 and kind='coaching' and status='booked' order by starts_at desc limit 1`, [partnerId]);
}

/** Last-30-day numbers, read as the partner (RLS), to pre-fill the questionnaire. Net only. */
export async function coachingStats(partnerId: string): Promise<CoachingStats> {
  return asPartner(partnerId, async (t) => {
    const r = (await t.query(`select
        (select count(*)::int from clicks where not is_bot and ts > now() - interval '30 days') clicks,
        (select count(*)::int from ledger where kind='commission' and not sync_adj and status <> 'reversed' and occurred_at > now() - interval '30 days') conversions,
        (select coalesce(sum(net_cents),0)::int from ledger where status <> 'reversed' and occurred_at > now() - interval '30 days') net_cents`))[0];
    const top = (await t.query(`select o.name from clicks c join partner_offer_catalog() o on o.id=c.offer_id where not c.is_bot and c.ts > now() - interval '30 days'
        group by o.name order by count(*) desc limit 1`))[0];
    const src = (await t.query(`select coalesce(source, utm->>'source', 'direct') s from clicks where not is_bot and ts > now() - interval '30 days' group by 1 order by count(*) desc limit 1`))[0];
    return { clicks: Number(r.clicks), conversions: Number(r.conversions), net_cents: Number(r.net_cents), top_offer: top?.name ?? null, top_source: src?.s ?? null };
  });
}

const PLATFORMS = ['TikTok', 'Instagram', 'YouTube', 'Facebook', 'X', 'Threads', 'Snapchat', 'Email list', 'Podcast', 'Other'];
export const COACHING_PLATFORMS = PLATFORMS;

export function cleanQuestionnaire(input: { goal?: unknown; platforms?: unknown; blockers?: unknown; monthly_target?: unknown }): Questionnaire {
  const str = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
  const platforms = (Array.isArray(input.platforms) ? input.platforms : [input.platforms]).map((p) => str(p, 30)).filter((p) => PLATFORMS.includes(p));
  return { goal: str(input.goal, 600), platforms: [...new Set(platforms)], blockers: str(input.blockers, 800), monthly_target: str(input.monthly_target, 40) };
}

export async function saveCoachingDraft(partnerId: string, qn: Questionnaire): Promise<void> {
  await patchXp(partnerId, { coaching_draft: { ...qn, saved_at: new Date().toISOString() } });
}

export type CoachingResult = { ok: true; booking: CoachingRow; rescheduled: boolean } | { ok: false; error: 'disabled' | 'not_active' | 'slot_taken' | 'invalid_slot' | 'questionnaire' };

export async function bookCoaching(partnerId: string, startIso: string, opts: { phone?: string; note?: string; tz?: string } = {}, now = new Date()): Promise<CoachingResult> {
  const cx = await creatorExperience();
  if (!cx.coaching_enabled) return { ok: false, error: 'disabled' };
  const p = await one<{ id: string; status: string; email: string; display_name: string; onboarding: any; is_demo: boolean }>(`select id, status, email, display_name, onboarding, is_demo from partners where id=$1`, [partnerId]);
  if (!p || p.status !== 'active') return { ok: false, error: 'not_active' };
  const draft = p.onboarding?.xp?.coaching_draft;
  if (!draft?.goal) return { ok: false, error: 'questionnaire' };
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return { ok: false, error: 'invalid_slot' };
  const existing = await liveCoaching(partnerId);
  const { settings, slots } = await coachingSlots(now, existing?.id);
  const slot = slots.find((x) => x.start.getTime() === start.getTime());
  if (!slot) return { ok: false, error: 'slot_taken' };
  const tz = opts.tz && isValidTz(opts.tz) ? opts.tz : settings.timezone;
  const stats = await coachingStats(partnerId);
  const questionnaire = { ...cleanQuestionnaire(draft), stats };
  const uid = `${crypto.randomUUID()}@coaching.${(await brand()).domain}`;
  let row: CoachingRow | undefined;
  try {
    row = await tx(async (t) => {
      if (existing) {
        return (await t.query<CoachingRow>(`update bookings set starts_at=$2, ends_at=$3, sequence=sequence+1, attendee_tz=$4, reminders_sent='[]', updated_at=now(),
            questionnaire=$5, note=coalesce(nullif($6,''), note), phone=coalesce(nullif($7,''), phone) where id=$1 and status='booked' returning *`,
          [existing.id, slot.start, slot.end, tz, JSON.stringify(questionnaire), (opts.note ?? '').slice(0, 500), (opts.phone ?? '').slice(0, 40)]))[0];
      }
      return (await t.query<CoachingRow>(`insert into bookings(kind, partner_id, starts_at, ends_at, ics_uid, attendee_tz, note, phone, questionnaire)
          values ('coaching',$1,$2,$3,$4,$5,$6,$7,$8) returning *`,
        [partnerId, slot.start, slot.end, uid, tz, (opts.note ?? '').slice(0, 500), (opts.phone ?? '').slice(0, 40), JSON.stringify(questionnaire)]))[0];
    });
  } catch (e: any) {
    if (/unique|duplicate|bookings_one/i.test(String(e?.message))) return { ok: false, error: 'slot_taken' };
    throw e;
  }
  if (!row) return { ok: false, error: 'slot_taken' };
  await sendCoachingEmails(p, row, existing ? 'rescheduled' : 'booked', settings).catch((e) => console.error('coaching email failed', e));
  return { ok: true, booking: row, rescheduled: !!existing };
}

export async function cancelCoaching(partnerId: string): Promise<boolean> {
  const b = await liveCoaching(partnerId);
  if (!b) return false;
  const row = (await q<CoachingRow>(`update bookings set status='cancelled', sequence=sequence+1, updated_at=now() where id=$1 and status='booked' returning *`, [b.id]))[0];
  if (!row) return false;
  const p = await one(`select id, email, display_name, is_demo from partners where id=$1`, [partnerId]);
  await sendCoachingEmails(p, row, 'cancelled', await coachingSettings()).catch((e) => console.error('coaching email failed', e));
  return true;
}

export const coachingUrl = () => `${appUrl()}/app/coaching`;

export async function coachingIcs(p: any, b: CoachingRow, s: BookingSettings, method: 'REQUEST' | 'CANCEL', forOwner: boolean) {
  const br = await brand();
  const start = new Date(b.starts_at), end = new Date(b.ends_at);
  const qn = b.questionnaire ?? {};
  const meeting = s.meeting_link || '';
  const summary = forOwner ? `${br.name} growth call: ${p.display_name}` : `${br.name} growth call`;
  const statsLine = qn.stats ? `${qn.stats.clicks} clicks, ${qn.stats.conversions} conversions, ${fmt(qn.stats.net_cents)} net` : '—';
  const description = forOwner
    ? [`Creator: ${p.display_name} <${p.email}>`, b.phone ? `Phone: ${b.phone}` : '', `Last 30 days: ${statsLine}`, `Goal: ${qn.goal || '—'}`,
      `Monthly target: ${qn.monthly_target || '—'}`, `Platforms: ${(qn.platforms ?? []).join(', ') || '—'}`, `Blockers: ${qn.blockers || '—'}`,
      meeting ? `Join: ${meeting}` : 'Video link: send it to the creator before the call.', `Partner: ${appUrl()}/admin/partners/${p.id}`].filter(Boolean).join('\n')
    : [`Your 1:1 growth call with the ${br.name} team. We'll review your numbers and build a plan to grow your earnings.`,
      meeting ? `Join: ${meeting}` : "We'll send the video link before the call.", `Reschedule or cancel: ${coachingUrl()}`].join('\n');
  const attendees = [{ name: p.display_name, email: p.email }, ...(s.owner_calendar_email ? [{ name: `${br.name} Partnerships`, email: s.owner_calendar_email }] : [])];
  const ics = buildIcs({ uid: b.ics_uid, sequence: b.sequence, method, start, end, summary, description, location: meeting || undefined, url: meeting || undefined,
    organizer: { name: `${br.name} Partnerships`, email: br.support_email }, attendees, alarmMinutes: 10 });
  return { ics, summary, description, start, end, meeting, statsLine };
}

async function sendCoachingEmails(p: any, b: CoachingRow, kind: 'booked' | 'rescheduled' | 'cancelled', s: BookingSettings) {
  if (!p || p.is_demo) return;
  const method = kind === 'cancelled' ? 'CANCEL' : 'REQUEST';
  const mine = await coachingIcs(p, b, s, method, false);
  const tz = b.attendee_tz && isValidTz(b.attendee_tz) ? b.attendee_tz : s.timezone;
  const att = (ics: string) => [{ filename: kind === 'cancelled' ? 'cancel.ics' : 'invite.ics', content: ics, contentType: `text/calendar; charset=utf-8; method=${method}` }];
  await sendEmail(`coaching_${kind}`, p.email, {
    name: p.display_name, call_time: fmtInTz(mine.start, tz), duration: String(Math.round((mine.end.getTime() - mine.start.getTime()) / 60000)),
    meeting_line: mine.meeting || "Video call. We'll send the link before the call.", manage_url: coachingUrl(),
    gcal_url: googleCalendarUrl({ start: mine.start, end: mine.end, title: mine.summary, details: mine.description, location: mine.meeting || undefined }),
  }, b.id, { attachments: att(mine.ics) });
  const owner = await coachingIcs(p, b, s, method, true);
  const qn = b.questionnaire ?? {};
  const action = kind === 'booked' ? 'Booked' : kind === 'rescheduled' ? 'Rescheduled' : 'Cancelled';
  const vars = { name: p.display_name, email: p.email, call_time: fmtInTz(owner.start, s.timezone), stats: owner.statsLine, goal: qn.goal || '—',
    platforms: (qn.platforms ?? []).join(', ') || '—', blockers: qn.blockers || '—', action, action_lower: action.toLowerCase(), admin_url: `${appUrl()}/admin/partners/${p.id}` };
  if (s.owner_calendar_email) await sendEmail('owner_coaching_booked', s.owner_calendar_email, vars, b.id, { attachments: att(owner.ics) });
  else await alertOwner(`Coaching ${action.toLowerCase()}: ${p.display_name}`, `${p.display_name} ${action.toLowerCase()} a growth call for ${vars.call_time}. Goal: ${vars.goal}`);
}

/** Admin: coaching calls for one partner (or all upcoming when partnerId is omitted). */
export async function coachingForAdmin(partnerId?: string) {
  return q(`select b.id, b.partner_id, b.starts_at, b.ends_at, b.status, b.questionnaire, b.note, b.phone, p.display_name, p.email
    from bookings b join partners p on p.id=b.partner_id where b.kind='coaching' and ($1::uuid is null or b.partner_id=$1::uuid)
    and ($1::uuid is not null or (b.starts_at > now() - interval '1 day' and b.status <> 'cancelled')) order by b.starts_at ${partnerId ? 'desc' : 'asc'} limit 50`, [partnerId ?? null]);
}

/** Hourly job: 24h and 1h reminders for coaching calls. Keyed per booking time so a reschedule re-arms them. */
export async function sendCoachingReminders(): Promise<number> {
  const s = await coachingSettings();
  const rows = await q(`select b.id, b.starts_at, b.attendee_tz, b.reminders_sent, p.email, p.display_name, p.is_demo from bookings b join partners p on p.id=b.partner_id
    where b.kind='coaching' and b.status='booked' and b.starts_at > now() and b.starts_at < now() + interval '25 hours'`);
  let n = 0;
  for (const c of rows) {
    if (c.is_demo) continue;
    const hrs = (new Date(c.starts_at).getTime() - Date.now()) / 3600000;
    const kind = hrs <= 1.1 ? '1h' : hrs <= 24.5 ? '24h' : null;
    if (!kind) continue;
    const key = `coach_${kind}:${new Date(c.starts_at).toISOString()}`;
    const claimed = await q(`update bookings set reminders_sent = reminders_sent || $2::jsonb where id=$1 and not (reminders_sent ? $3) returning id`, [c.id, JSON.stringify([key]), key]);
    if (!claimed.length) continue;
    await sendEmail('coaching_reminder', c.email, {
      name: c.display_name, when: kind === '1h' ? 'in 1 hour' : 'tomorrow', call_time: fmtInTz(new Date(c.starts_at), c.attendee_tz || s.timezone),
      meeting_line: s.meeting_link || "Video call. We'll send the link before the call.", manage_url: coachingUrl(),
    }, c.id).catch(() => undefined);
    n++;
  }
  return n;
}
