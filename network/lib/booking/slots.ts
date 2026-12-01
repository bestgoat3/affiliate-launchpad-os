import { wallOf, zonedToUtc, addDays } from './tz';

export type DayKey = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
export const DAY_KEYS: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export interface BookingSettings {
  timezone: string;
  availability: Record<DayKey, { start: string; end: string }[]>;
  slot_minutes: number;
  buffer_minutes: number;
  min_notice_hours: number;
  window_days: number;
  meeting_link: string;
  owner_calendar_email: string;
  busy_ics_url: string;
}

const ALL_DAYS = (start: string, end: string) => Object.fromEntries(DAY_KEYS.map((k) => [k, [{ start, end }]])) as BookingSettings['availability'];

export const DEFAULT_BOOKING: BookingSettings = {
  timezone: 'America/Los_Angeles',
  availability: ALL_DAYS('10:00', '21:00'),
  slot_minutes: 15,
  buffer_minutes: 5,
  min_notice_hours: 6,
  window_days: 14,
  meeting_link: '',
  owner_calendar_email: '',
  busy_ics_url: '',
};

export interface Interval { start: Date; end: Date }
export interface Slot { start: Date; end: Date }

const hm = (s: string): [number, number] | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h <= 24 && mi < 60 ? [h, mi] : null;
};

/**
 * Bookable slots: every `slot_minutes` step inside each availability range (in the booking zone), at least
 * `min_notice_hours` from now, within `window_days`, and not within `buffer_minutes` of any busy interval.
 */
export function generateSlots(s: BookingSettings, now: Date, busy: Interval[]): Slot[] {
  const slotMs = s.slot_minutes * 60_000;
  const bufMs = s.buffer_minutes * 60_000;
  const earliest = now.getTime() + s.min_notice_hours * 3600_000;
  const latest = now.getTime() + s.window_days * 86400_000;
  const blocks = busy.map((b) => ({ a: b.start.getTime() - bufMs, z: b.end.getTime() + bufMs }));
  const today = wallOf(now, s.timezone);
  const out: Slot[] = [];
  for (let i = 0; i <= s.window_days; i++) {
    const day = addDays(today.y, today.m, today.d, i);
    const dow = new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay();
    for (const r of s.availability[DAY_KEYS[dow]] ?? []) {
      const a = hm(r.start), z = hm(r.end);
      if (!a || !z) continue;
      const rangeStart = zonedToUtc(day.y, day.m, day.d, a[0], a[1], s.timezone).getTime();
      const rangeEnd = zonedToUtc(day.y, day.m, day.d, z[0], z[1], s.timezone).getTime();
      for (let t = rangeStart; t + slotMs <= rangeEnd; t += slotMs) {
        if (t < earliest || t > latest) continue;
        const e = t + slotMs;
        if (blocks.some((b) => t < b.z && e > b.a)) continue;
        out.push({ start: new Date(t), end: new Date(e) });
      }
    }
  }
  out.sort((x, y) => x.start.getTime() - y.start.getTime());
  // De-duplicate (overlapping availability ranges on the same day).
  return out.filter((x, i) => i === 0 || x.start.getTime() !== out[i - 1].start.getTime());
}

export function normalizeBookingSettings(v: Partial<BookingSettings> | null | undefined): BookingSettings {
  const s = { ...DEFAULT_BOOKING, ...(v ?? {}) };
  const clamp = (n: unknown, lo: number, hi: number, d: number) => { const x = Number(n); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d; };
  return {
    ...s,
    slot_minutes: clamp(s.slot_minutes, 5, 240, 15),
    buffer_minutes: clamp(s.buffer_minutes, 0, 120, 5),
    min_notice_hours: clamp(s.min_notice_hours, 0, 24 * 14, 6),
    window_days: clamp(s.window_days, 1, 60, 14),
    availability: Object.fromEntries(DAY_KEYS.map((k) => [k, Array.isArray(s.availability?.[k]) ? s.availability[k].filter((r) => hm(r.start) && hm(r.end)) : []])) as BookingSettings['availability'],
  };
}
