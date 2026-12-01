import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { currentUser, sessionMfaOk } from '@/lib/auth';
import { recentSnapshots, networkInsights, brandSafe } from '@/lib/insights';
import { rateLimit } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

function tokenOk(req: NextRequest): boolean {
  const secret = process.env.INSIGHTS_TOKEN ?? '';
  if (secret.length < 16) return false;
  const given = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '') || req.nextUrl.searchParams.get('token') || '';
  const a = Buffer.from(given), b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Last N weekly snapshots (+ the current week so far) for pitch decks.
 * Auth: Authorization: Bearer INSIGHTS_TOKEN (or ?token=), or an owner/admin session with 2FA.
 * ?weeks=12 (1..104). Response: { weeks: [{week_start, brand_safe, internal}], current_week: brand_safe }
 */
export async function GET(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  if (!rateLimit(`insights-weekly:${ip}`, 30, 60_000)) return NextResponse.json({ error: 'rate limited' }, { status: 429 });
  let ok = tokenOk(req);
  if (!ok) {
    const u = await currentUser();
    ok = !!u && (u.role === 'owner' || u.role === 'admin') && (await sessionMfaOk());
  }
  if (!ok) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const weeks = Math.max(1, Math.min(104, Number(req.nextUrl.searchParams.get('weeks') ?? 12) || 12));
  const [snaps, cur] = await Promise.all([recentSnapshots(weeks), networkInsights('week', false)]);
  return NextResponse.json({
    weeks: snaps.map((s) => ({ week_start: s.week_start, brand_safe: s.metrics?.brand_safe ?? null, internal: s.metrics?.internal ?? null })),
    current_week: brandSafe(cur, { topCreators: true }),
    generated_at: new Date().toISOString(),
  }, { headers: { 'cache-control': 'no-store' } });
}
