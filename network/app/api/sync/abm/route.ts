import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { syncAbmDay } from '@/lib/abm-sync';
import { rateLimit } from '@/lib/ratelimit';

const Row = z.object({
  s1: z.string().max(200).nullish(), s2: z.string().max(200).nullish(), s3: z.string().max(200).nullish(),
  campaign: z.string().max(300).nullish(), content_unit: z.string().max(300).nullish(),
  clicks: z.union([z.number(), z.string().max(20)]).nullish(), earnings: z.union([z.number(), z.string().max(30)]).nullable(),
});
const Body = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), rows: z.array(Row).max(5000) });

function safeEq(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Daily AdsByMoney SubID report for one day -> exact-match our revenue for that day, and store every metric of the
 * owner's own traffic per campaign (clicks, earnings, estimated conversions) in network_daily.
 * Re-posting an already synced day is safe: revenue moves only by the difference and network_daily is refreshed.
 * Bearer ABM_SYNC_TOKEN (or POSTBACK_TOKEN).
 */
export async function POST(req: NextRequest) {
  // Strict limit for unauthenticated callers (guessing), generous for the authenticated owner sync
  // (a one-time history backfill posts one request per day for a whole year).
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const secrets = [process.env.ABM_SYNC_TOKEN, process.env.POSTBACK_TOKEN].filter((s): s is string => !!s && s.length >= 16);
  if (!token || !secrets.some((s) => safeEq(token, s))) {
    if (!rateLimit('abm-sync-unauth', 30, 3600_000)) return NextResponse.json({ ok: false, error: 'rate' }, { status: 429 });
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }
  if (!rateLimit('abm-sync', 1500, 3600_000)) return NextResponse.json({ ok: false, error: 'rate' }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'bad body', issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
  try {
    const r = await syncAbmDay(parsed.data.date, parsed.data.rows, 'api');
    return NextResponse.json({ ok: true, ...r });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: String(e?.message ?? e) }, { status: 500 });
  }
}
