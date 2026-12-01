// In-memory fixed-window limiter. Per instance; swap for Upstash in multi-instance production (see BACKLOG.md).
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); if (buckets.size > 50000) buckets.clear(); return true; }
  b.n++;
  return b.n <= max;
}
