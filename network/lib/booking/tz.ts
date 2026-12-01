// Time-zone math with Intl only (no deps). All instants are JS Dates (UTC); wall times are {y,m,d,h,mi} in a zone.

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
    fmtCache.set(tz, f);
  }
  return f;
}

export interface Wall { y: number; m: number; d: number; h: number; mi: number; s: number; dow: number }
const DOW: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function isValidTz(tz: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

/** Wall-clock parts of an instant in a zone. */
export function wallOf(date: Date, tz: string): Wall {
  const p: Record<string, string> = {};
  for (const x of fmt(tz).formatToParts(date)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second, dow: DOW[p.weekday] };
}

/** Offset (ms) of a zone at an instant: wall time minus UTC. */
export function offsetMs(date: Date, tz: string): number {
  const w = wallOf(date, tz);
  return Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s) - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * The instant when a wall time occurs in a zone. Handles DST: a time that does not exist (spring-forward gap)
 * resolves to the same wall offset as just before the gap shifted forward; an ambiguous time (fall-back) uses the first occurrence.
 */
export function zonedToUtc(y: number, m: number, d: number, h: number, mi: number, tz: string): Date {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const o1 = offsetMs(new Date(guess), tz);
  let t = guess - o1;
  const o2 = offsetMs(new Date(t), tz);
  if (o2 !== o1) t = guess - o2;
  // Ambiguous (fall back): prefer the earlier instant if it maps to the same wall time.
  const earlier = t - 3600_000;
  const we = wallOf(new Date(earlier), tz);
  if (we.y === y && we.m === m && we.d === d && we.h === h && we.mi === mi) t = earlier;
  return new Date(t);
}

/** Calendar date string YYYY-MM-DD of an instant in a zone. */
export function dateKey(date: Date, tz: string): string {
  const w = wallOf(date, tz);
  return `${w.y}-${String(w.m).padStart(2, '0')}-${String(w.d).padStart(2, '0')}`;
}

/** Adds whole calendar days to a Y-M-D (zone-independent arithmetic). */
export function addDays(y: number, m: number, d: number, n: number): { y: number; m: number; d: number } {
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function tzAbbrev(date: Date, tz: string): string {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(date);
  return p.find((x) => x.type === 'timeZoneName')?.value ?? tz;
}

export function fmtInTz(date: Date, tz: string): string {
  return `${new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date)} ${tzAbbrev(date, tz)}`;
}
