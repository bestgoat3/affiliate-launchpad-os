import { NextResponse, type NextRequest } from 'next/server';
import { rateLimit } from '@/lib/ratelimit';
import { validSheetKey, creatorsFeedCsv, dailyFeedCsv } from '@/lib/sheet-feed';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const notFound = () => new NextResponse('Not found', { status: 404, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

/**
 * Private CSV feeds for the owner's Google Sheet: GET /api/sheet/creators.csv?key=… and /api/sheet/daily.csv?key=…,
 * pulled with =IMPORTDATA(). The key (lib/sheet-feed.ts) is the only credential; anything else is a 404.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ feed: string }> }) {
  const { feed } = await params;
  const key = req.nextUrl.searchParams.get('key');
  if (!validSheetKey(key)) {
    if (!rateLimit('sheet-feed-unauth', 30, 3600_000)) return new NextResponse('Too many requests', { status: 429, headers: { 'cache-control': 'no-store' } });
    return notFound();
  }
  if (!rateLimit('sheet-feed', 600, 3600_000)) return new NextResponse('Too many requests', { status: 429, headers: { 'cache-control': 'no-store' } });
  const build = feed === 'creators.csv' ? creatorsFeedCsv : feed === 'daily.csv' ? dailyFeedCsv : null;
  if (!build) return notFound();
  return new NextResponse(await build(), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}
