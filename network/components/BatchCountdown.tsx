'use client';
import { useEffect, useState } from 'react';

/** Next Sunday 23:59:59 America/New_York, as a UTC timestamp. */
function nextCutoff(now: number): number {
  const tz = 'America/New_York';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  const daysToSun = (7 - dow) % 7;
  const secsToday = Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second);
  return now + (daysToSun * 86400 + (86399 - secsToday)) * 1000;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Live countdown to the weekly batch cutoff. Server HTML and the first client render show the same fixed-width
 *  placeholder (no hydration mismatch, no layout shift); the clock starts after mount. */
export function BatchCountdown() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, nextCutoff(Date.now()) - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  if (left === null) return <span className="whitespace-nowrap tabular-nums">-d --h --m --s</span>;
  const s = Math.floor(left / 1000);
  return <span className="whitespace-nowrap tabular-nums">{Math.floor(s / 86400)}d {pad(Math.floor((s % 86400) / 3600))}h {pad(Math.floor((s % 3600) / 60))}m {pad(s % 60)}s</span>;
}
