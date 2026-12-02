import { NextResponse, type NextRequest } from 'next/server';
import { recordClientErrors } from '@/lib/client-errors';
import { clientIp } from '@/lib/redirect';

export const dynamic = 'force-dynamic';

/** Beacon target for components/GlitchReporter.tsx. Public, same-origin only, small bodies, rate-limited per IP. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (origin && origin !== req.nextUrl.origin && origin !== (process.env.APP_URL ?? '').replace(/\/$/, '')) return new NextResponse(null, { status: 403 });
  const text = await req.text().catch(() => '');
  if (!text || text.length > 8000) return new NextResponse(null, { status: 400 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return new NextResponse(null, { status: 400 }); }
  // Over the per-IP limit: dropped quietly (a beacon cannot act on a 429 anyway).
  await recordClientErrors(body, clientIp(req)).catch(() => 0);
  return new NextResponse(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}
