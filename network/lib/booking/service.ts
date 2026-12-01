import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { q, one, tx } from '../db';
import { getSetting, brand, appUrl } from '../settings';
import { sendEmail, alertOwner } from '../email';
import { setStage } from '../vetting';
import { generateSlots, normalizeBookingSettings, type BookingSettings, type Interval, type Slot } from './slots';
import { busyFromIcs, buildIcs, googleCalendarUrl } from './ics';
import { fmtInTz, isValidTz } from './tz';

function privateCfg(): Record<string, any> {
  try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config', 'private.json'), 'utf8')); } catch { return {}; }
}

/** Admin settings, with private defaults (owner calendar email, busy ICS URL) from env / gitignored config. */
export async function getBookingSettings(): Promise<BookingSettings> {
  const s = normalizeBookingSettings(await getSetting<Partial<BookingSettings>>('booking'));
  const pc = privateCfg();
  return {
    ...s,
    timezone: isValidTz(s.timezone) ? s.timezone : 'America/Los_Angeles',
    owner_calendar_email: s.owner_calendar_email || process.env.OWNER_CALENDAR_EMAIL || pc.owner_calendar_email || '',
    busy_ics_url: s.busy_ics_url || process.env.BUSY_ICS_URL || pc.busy_ics_url || '',
  };
}

// ---------- busy calendar (Google "secret address in iCal format") ----------
const icsCache = new Map<string, { at: number; text: string }>();
export function clearIcsCache(): void { icsCache.clear(); }

export async function fetchBusyIcs(url: string): Promise<string> {
  if (!/^https:\/\//.test(url)) return '';
  const hit = icsCache.get(url);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.text;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { accept: 'text/calendar' } });
    const text = r.ok ? (await r.text()).slice(0, 5_000_000) : '';
    icsCache.set(url, { at: Date.now(), text });
    return text;
  } catch {
    return hit?.text ?? ''; // keep serving the last good copy if Google is slow
  } finally { clearTimeout(timer); }
}

export async function busyIntervals(s: BookingSettings, from: Date, to: Date, excludeBookingId?: string): Promise<Interval[]> {
  const rows = await q<{ starts_at: string; ends_at: string }>(`select starts_at, ends_at from bookings where status='booked' and ends_at > $1 and starts_at < $2 and ($3::uuid is null or id <> $3::uuid)`,
    [from, to, excludeBookingId ?? null]);
  const busy: Interval[] = rows.map((r) => ({ start: new Date(r.starts_at), end: new Date(r.ends_at) }));
  if (s.busy_ics_url) busy.push(...busyFromIcs(await fetchBusyIcs(s.busy_ics_url), from, to, s.timezone));
  return busy;
}

export async function availableSlots(now = new Date(), excludeBookingId?: string): Promise<{ settings: BookingSettings; slots: Slot[] }> {
  const s = await getBookingSettings();
  const to = new Date(now.getTime() + (s.window_days + 1) * 86400_000);
  const slots = generateSlots(s, now, await busyIntervals(s, now, to, excludeBookingId));
  return { settings: s, slots };
}

// ---------- booking lifecycle ----------
export interface BookingRow { id: string; application_id: string; starts_at: string; ends_at: string; status: string; ics_uid: string; sequence: number; attendee_tz: string | null; note: string; phone: string }

export async function liveBooking(applicationId: string): Promise<BookingRow | null> {
  return one<BookingRow>(`select * from bookings where application_id=$1 and status='booked' order by starts_at desc limit 1`, [applicationId]);
}

async function appByToken(token: string) {
  if (!token || token.length < 16) return null;
  return one(`select * from applications where resume_token=$1`, [token]);
}

const BOOKABLE_STAGES = ['applied', 'auto_scored', 'info_requested', 'call_booked', 'call_done'];

export type BookResult = { ok: true; booking: BookingRow; rescheduled: boolean } | { ok: false; error: 'not_found' | 'not_bookable' | 'slot_taken' | 'invalid_slot' };

/**
 * Books (or moves) the applicant's call. Availability is re-checked on the server and the database enforces one live
 * booking per slot, so two people racing for the same time can never both get it.
 */
export async function bookCall(token: string, startIso: string, opts: { note?: string; phone?: string; tz?: string } = {}, now = new Date()): Promise<BookResult> {
  const app = await appByToken(token);
  if (!app) return { ok: false, error: 'not_found' };
  if (!BOOKABLE_STAGES.includes(app.stage)) return { ok: false, error: 'not_bookable' };
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return { ok: false, error: 'invalid_slot' };
  const existing = await liveBooking(app.id);
  const { settings, slots } = await availableSlots(now, existing?.id);
  const slot = slots.find((x) => x.start.getTime() === start.getTime());
  if (!slot) return { ok: false, error: existing?.starts_at && new Date(existing.starts_at).getTime() === start.getTime() ? 'invalid_slot' : 'slot_taken' };
  const tz = opts.tz && isValidTz(opts.tz) ? opts.tz : settings.timezone;
  // Look up everything before the transaction: on the embedded database a query outside the tx would wait on it forever.
  const uid = `${crypto.randomUUID()}@booking.${(await brand()).domain}`;
  let booking: BookingRow;
  try {
    booking = await tx(async (t) => {
      if (existing) {
        return (await t.query<BookingRow>(`update bookings set starts_at=$2, ends_at=$3, sequence=sequence+1, attendee_tz=$4, reminders_sent='[]', updated_at=now(),
            note=coalesce(nullif($5,''), note), phone=coalesce(nullif($6,''), phone) where id=$1 and status='booked' returning *`,
          [existing.id, slot.start, slot.end, tz, (opts.note ?? '').slice(0, 500), (opts.phone ?? '').slice(0, 40)]))[0];
      }
      return (await t.query<BookingRow>(`insert into bookings(application_id, starts_at, ends_at, ics_uid, attendee_tz, note, phone) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
        [app.id, slot.start, slot.end, uid, tz, (opts.note ?? '').slice(0, 500), (opts.phone ?? '').slice(0, 40)]))[0];
    });
  } catch (e: any) {
    if (/bookings_one_per_slot|unique|duplicate/i.test(String(e?.message))) return { ok: false, error: 'slot_taken' };
    throw e;
  }
  if (!booking) return { ok: false, error: 'slot_taken' };
  await q(`update applications set call_at=$2, updated_at=now() where id=$1`, [app.id, booking.starts_at]);
  if (app.stage !== 'call_booked') await setStage(app.id, 'call_booked', 'applicant', existing ? 'rescheduled' : 'booked on site');
  else await q(`insert into application_events(application_id, stage, note, actor) values ($1,'call_booked',$2,'applicant')`, [app.id, existing ? 'rescheduled' : 'booked on site']);
  await sendBookingEmails(app, booking, existing ? 'rescheduled' : 'booked', settings).catch((e) => console.error('booking email failed', e));
  return { ok: true, booking, rescheduled: !!existing };
}

export async function cancelCall(token: string): Promise<boolean> {
  const app = await appByToken(token);
  if (!app) return false;
  const b = await liveBooking(app.id);
  if (!b) return false;
  const row = (await q<BookingRow>(`update bookings set status='cancelled', sequence=sequence+1, updated_at=now() where id=$1 and status='booked' returning *`, [b.id]))[0];
  if (!row) return false;
  await q(`update applications set call_at=null, updated_at=now() where id=$1`, [app.id]);
  if (app.stage === 'call_booked') await setStage(app.id, 'auto_scored', 'applicant', 'call cancelled');
  await sendBookingEmails(app, row, 'cancelled', await getBookingSettings()).catch((e) => console.error('booking email failed', e));
  return true;
}

/** Admin: the call happened, or the applicant did not show (sends one rebook email). */
export async function setBookingOutcome(bookingId: string, outcome: 'done' | 'no_show', actor: string): Promise<void> {
  const b = (await q<BookingRow>(`update bookings set status=$2, updated_at=now() where id=$1 and status='booked' returning *`, [bookingId, outcome]))[0];
  if (!b) return;
  const app = (await one(`select * from applications where id=$1`, [b.application_id]))!;
  if (outcome === 'done') { await setStage(app.id, 'call_done', actor); return; }
  await q(`update applications set call_at=null, updated_at=now() where id=$1`, [app.id]);
  await setStage(app.id, 'auto_scored', actor, 'no-show');
  await sendEmail('no_show_rebook', app.email, { name: app.name, booking_url: manageUrl(app.resume_token) }, app.id);
}

export const manageUrl = (resumeToken: string) => `${appUrl()}/apply/book?t=${encodeURIComponent(resumeToken)}`;

export async function invitePayload(app: any, b: BookingRow, s: BookingSettings, method: 'REQUEST' | 'CANCEL' | 'PUBLISH', forOwner: boolean) {
  const br = await brand();
  const start = new Date(b.starts_at), end = new Date(b.ends_at);
  const summary = forOwner ? `${br.name} call: ${app.name}` : `${br.name} partner call`;
  const meeting = s.meeting_link || '';
  const audience = (app.answers?.socials ?? []).map((x: any) => `${x.platform} ${x.handle}${x.followers ? ` (${Number(x.followers).toLocaleString('en-US')})` : ''}`).join(', ') || '—';
  const description = forOwner
    ? [`Applicant: ${app.name} <${app.email}>`, app.phone || b.phone ? `Phone: ${b.phone || app.phone}` : '', `Score: ${app.score ?? '—'}`, `Audience: ${audience}`,
      `Niche: ${app.answers?.niche ?? '—'}`, b.note ? `Note: ${b.note}` : '', meeting ? `Join: ${meeting}` : 'Video link: send it to the applicant before the call.',
      `Application: ${appUrl()}/admin/applications/${app.id}`].filter(Boolean).join('\n')
    : [`A short call with the ${br.name} partnerships team about your audience, your content, and your 90-day goals.`,
      meeting ? `Join: ${meeting}` : "We'll send the video link before the call.", `Reschedule or cancel: ${manageUrl(app.resume_token)}`].join('\n');
  const attendees = [{ name: app.name, email: app.email }, ...(s.owner_calendar_email ? [{ name: `${br.name} Partnerships`, email: s.owner_calendar_email }] : [])];
  const ics = buildIcs({ uid: b.ics_uid, sequence: b.sequence, method, start, end, summary, description, location: meeting || undefined, url: meeting || undefined,
    organizer: { name: `${br.name} Partnerships`, email: br.support_email }, attendees, alarmMinutes: 10 });
  return { ics, summary, description, start, end, meeting };
}

async function sendBookingEmails(app: any, b: BookingRow, kind: 'booked' | 'rescheduled' | 'cancelled', s: BookingSettings) {
  const method = kind === 'cancelled' ? 'CANCEL' : 'REQUEST';
  const mine = await invitePayload(app, b, s, method, false);
  const tz = b.attendee_tz && isValidTz(b.attendee_tz) ? b.attendee_tz : s.timezone;
  const vars = {
    name: app.name, call_time: fmtInTz(mine.start, tz), duration: String(Math.round((mine.end.getTime() - mine.start.getTime()) / 60000)),
    meeting_line: mine.meeting || "Video call. We'll send the link before the call.", manage_url: manageUrl(app.resume_token),
    gcal_url: googleCalendarUrl({ start: mine.start, end: mine.end, title: mine.summary, details: mine.description, location: mine.meeting || undefined }),
  };
  const att = (ics: string) => [{ filename: kind === 'cancelled' ? 'cancel.ics' : 'invite.ics', content: ics, contentType: `text/calendar; charset=utf-8; method=${method}` }];
  await sendEmail(kind === 'booked' ? 'call_booked' : kind === 'rescheduled' ? 'call_rescheduled' : 'call_cancelled', app.email, vars, app.id, { attachments: att(mine.ics) });
  // Owner copy: same event UID (one calendar entry), with the applicant summary in the description.
  const owner = await invitePayload(app, b, s, method, true);
  const action = kind === 'booked' ? 'Booked' : kind === 'rescheduled' ? 'Rescheduled' : 'Cancelled';
  const ownerVars = { name: app.name, email: app.email, call_time: fmtInTz(owner.start, s.timezone), score: String(app.score ?? '—'),
    audience: (app.answers?.socials ?? []).map((x: any) => `${x.platform} ${x.handle}`).join(', ') || '—', niche: app.answers?.niche ?? '—', note: b.note || '—',
    action, action_lower: action.toLowerCase(), admin_url: `${appUrl()}/admin/applications/${app.id}` };
  if (s.owner_calendar_email) await sendEmail('owner_call_booked', s.owner_calendar_email, ownerVars, app.id, { attachments: att(owner.ics) });
  else await alertOwner(`${action}: ${app.name}`, `${app.name} ${action.toLowerCase()} a call for ${ownerVars.call_time}. Set the owner calendar email in Admin → Settings → Booking to get calendar invites.`);
}
