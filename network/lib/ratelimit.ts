// In-memory fixed-window limiter. Per instance; swap for Upstash in multi-instance production (see BACKLOG.md).
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    // Never wipe every bucket on overflow (a flood of junk keys would reset login/2FA limits). Drop expired ones,
    // then the oldest few if still over the cap.
    if (buckets.size > 50000) {
      for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
      if (buckets.size > 50000) { let drop = buckets.size - 45000; for (const k of buckets.keys()) { if (drop-- <= 0) break; buckets.delete(k); } }
    }
    return true;
  }
  b.n++;
  return b.n <= max;
}
