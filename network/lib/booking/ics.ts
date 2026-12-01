import { zonedToUtc, isValidTz, wallOf, addDays } from './tz';
import type { Interval } from './slots';

// ---------- Writing (RFC 5545) ----------

export function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Folds a content line at 75 octets (UTF-8), continuation lines start with one space. Never splits a multi-byte char. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  let curBytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (curBytes + b > limit) { parts.push(cur); cur = ''; curBytes = 0; limit = 74; } // continuation lines carry a leading space
    cur += ch; curBytes += b;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

export const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export interface InviteInput {
  uid: string; sequence: number; method: 'REQUEST' | 'CANCEL' | 'PUBLISH';
  start: Date; end: Date; summary: string; description: string; location?: string; url?: string;
  organizer: { name: string; email: string }; attendees: { name?: string; email: string }[];
  stamp?: Date; alarmMinutes?: number;
}

export function buildIcs(e: InviteInput): string {
  const L: string[] = ['BEGIN:VCALENDAR', 'PRODID:-//Noblevant//Partner Booking//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN', `METHOD:${e.method}`, 'BEGIN:VEVENT',
    `UID:${e.uid}`, `SEQUENCE:${e.sequence}`, `DTSTAMP:${icsDate(e.stamp ?? new Date())}`, `DTSTART:${icsDate(e.start)}`, `DTEND:${icsDate(e.end)}`,
    `SUMMARY:${icsEscape(e.summary)}`, `DESCRIPTION:${icsEscape(e.description)}`,
    `ORGANIZER;CN=${icsEscape(e.organizer.name)}:mailto:${e.organizer.email}`];
  for (const a of e.attendees) {
    L.push(`ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=${e.method === 'CANCEL' ? 'DECLINED' : 'NEEDS-ACTION'};RSVP=TRUE${a.name ? `;CN=${icsEscape(a.name)}` : ''}:mailto:${a.email}`);
  }
  if (e.location) L.push(`LOCATION:${icsEscape(e.location)}`);
  if (e.url) L.push(`URL:${e.url}`);
  L.push(`STATUS:${e.method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`, 'TRANSP:OPAQUE');
  if (e.method !== 'CANCEL') L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:-PT${e.alarmMinutes ?? 10}M`, `DESCRIPTION:${icsEscape(e.summary)}`, 'END:VALARM');
  L.push('END:VEVENT', 'END:VCALENDAR');
  return L.map(foldLine).join('\r\n') + '\r\n';
}

export function googleCalendarUrl(e: { start: Date; end: Date; title: string; details: string; location?: string }): string {
  const u = new URL('https://calendar.google.com/calendar/render');
  u.searchParams.set('action', 'TEMPLATE');
  u.searchParams.set('text', e.title);
  u.searchParams.set('dates', `${icsDate(e.start)}/${icsDate(e.end)}`);
  u.searchParams.set('details', e.details);
  if (e.location) u.searchParams.set('location', e.location);
  return u.toString();
}

// ---------- Reading (busy calendar feed) ----------

interface Prop { name: string; params: Record<string, string>; value: string }

function unfold(text: string): string[] {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function parseProp(line: string): Prop | null {
  const i = line.indexOf(':');
  if (i < 0) return null;
  const [name, ...params] = line.slice(0, i).split(';');
  const p: Record<string, string> = {};
  for (const x of params) { const [k, v] = x.split('='); if (k) p[k.toUpperCase()] = (v ?? '').replace(/^"|"$/g, ''); }
  return { name: name.toUpperCase(), params: p, value: line.slice(i + 1) };
}

/** Parses an ICS date/date-time property into an instant. All-day dates are taken in `fallbackTz`. */
export function parseIcsTime(p: Prop, fallbackTz: string): { at: Date; allDay: boolean } | null {
  const v = p.value.trim();
  const dm = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (dm || p.params.VALUE === 'DATE') {
    const m = dm ?? /^(\d{4})(\d{2})(\d{2})/.exec(v);
    if (!m) return null;
    return { at: zonedToUtc(+m[1], +m[2], +m[3], 0, 0, fallbackTz), allDay: true };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (!m) return null;
  if (m[7] === 'Z') return { at: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])), allDay: false };
  const tz = p.params.TZID && isValidTz(p.params.TZID) ? p.params.TZID : fallbackTz;
  const at = zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], tz);
  return { at: new Date(at.getTime() + +m[6] * 1000), allDay: false };
}

function parseDuration(v: string): number {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return 0;
  const ms = ((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 86400 + +(m[4] ?? 0) * 3600 + +(m[5] ?? 0) * 60 + +(m[6] ?? 0)) * 1000;
  return m[1] === '-' ? -ms : ms;
}

const BYDAY: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

/**
 * Busy intervals from an ICS feed that overlap [from, to]. Supports DTSTART/DTEND/DURATION, TZID, all-day,
 * RRULE FREQ=DAILY|WEEKLY (INTERVAL, COUNT, UNTIL, BYDAY), EXDATE; skips cancelled and transparent (free) events.
 */
export function busyFromIcs(text: string, from: Date, to: Date, fallbackTz: string): Interval[] {
  const out: Interval[] = [];
  const lines = unfold(text);
  let ev: Prop[] | null = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = []; continue; }
    if (line === 'END:VEVENT') { if (ev) out.push(...expand(ev, from, to, fallbackTz)); ev = null; continue; }
    if (ev) { const p = parseProp(line); if (p) ev.push(p); }
  }
  return out;
}

function expand(props: Prop[], from: Date, to: Date, tz: string): Interval[] {
  const get = (n: string) => props.find((p) => p.name === n);
  if (get('STATUS')?.value.trim().toUpperCase() === 'CANCELLED') return [];
  if (get('TRANSP')?.value.trim().toUpperCase() === 'TRANSPARENT') return [];
  const ds = get('DTSTART');
  if (!ds) return [];
  const start = parseIcsTime(ds, tz);
  if (!start) return [];
  let durMs: number;
  const de = get('DTEND');
  const du = get('DURATION');
  if (de) { const e = parseIcsTime(de, tz); durMs = e ? e.at.getTime() - start.at.getTime() : 0; }
  else if (du) durMs = parseDuration(du.value);
  else durMs = start.allDay ? 86400_000 : 0;
  if (durMs <= 0) return [];
  const ex = new Set(props.filter((p) => p.name === 'EXDATE').flatMap((p) => p.value.split(',').map((v) => parseIcsTime({ ...p, value: v }, tz)?.at.getTime())).filter(Boolean) as number[]);
  const starts: number[] = [];
  const rr = get('RRULE');
  if (!rr) starts.push(start.at.getTime());
  else {
    const r: Record<string, string> = Object.fromEntries(rr.value.split(';').map((x) => x.split('=') as [string, string]));
    const freq = r.FREQ;
    const interval = Math.max(1, +(r.INTERVAL ?? 1));
    const count = r.COUNT ? +r.COUNT : Infinity;
    const until = r.UNTIL ? parseIcsTime({ name: 'UNTIL', params: {}, value: r.UNTIL }, tz)?.at.getTime() ?? Infinity : Infinity;
    const hardEnd = Math.min(until, to.getTime());
    // Recurrences keep the event's wall-clock time in its own zone, so they stay put across DST changes.
    const evTz = ds.params.TZID && isValidTz(ds.params.TZID) ? ds.params.TZID : tz;
    const w0 = wallOf(start.at, evTz);
    const at = (dayOffset: number) => { const d = addDays(w0.y, w0.m, w0.d, dayOffset); return zonedToUtc(d.y, d.m, d.d, w0.h, w0.mi, evTz).getTime() + w0.s * 1000; };
    let n = 0;
    if (freq === 'DAILY') {
      for (let k = 0; n < count && k < 3660; k += interval) { const t = at(k); if (t > hardEnd) break; starts.push(t); n++; }
    } else if (freq === 'WEEKLY') {
      const days = (r.BYDAY ? r.BYDAY.split(',').map((d) => BYDAY[d.slice(-2)]).filter((x) => x != null) : [w0.dow]).sort();
      for (let wk = 0; n < count && wk < 600; wk += interval) {
        if (at(wk * 7 - w0.dow) > hardEnd) break;
        for (const dw of days) {
          const t = at(wk * 7 - w0.dow + dw);
          if (t < start.at.getTime() || t > hardEnd || n >= count) continue;
          starts.push(t); n++;
        }
      }
    } else starts.push(start.at.getTime()); // unsupported FREQ: treat as a single event
  }
  return starts.filter((t) => !ex.has(t)).map((t) => ({ start: new Date(t), end: new Date(t + durMs) }))
    .filter((i) => i.end > from && i.start < to);
}
