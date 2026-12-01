import { NextResponse, type NextRequest } from 'next/server';
import { one } from '@/lib/db';
import { normalizeDomain, refreshLogo } from '@/lib/logo-fetch';

const inFlight = new Set<string>();

/** Same-origin company logo. Only domains in our catalog are served (never an open fetch proxy). */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ domain: string }> }) {
  const { domain } = await ctx.params;
  const d = normalizeDomain(decodeURIComponentSafe(domain));
  if (!d) return new NextResponse('Not found', { status: 404 });
  const known = await one(`select 1 from offer_companies where lower(domain)=$1 or lower(domain)='www.'||$1 limit 1`, [d]);
  const row = await one<{ content: Buffer | null; content_type: string | null; status: string }>(`select content, content_type, status from company_logos where domain=$1`, [d]);
  if (row?.status === 'ok' && row.content) {
    const body = new Uint8Array(row.content);
    return new NextResponse(body, {
      headers: {
        'content-type': row.content_type ?? 'image/png',
        'cache-control': 'public, max-age=604800, stale-while-revalidate=86400',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  }
  if (!known) return new NextResponse('Not found', { status: 404 });
  if (!inFlight.has(d) && row?.status !== 'failed') {
    inFlight.add(d);
    void refreshLogo(d).catch(() => undefined).finally(() => inFlight.delete(d));
  }
  // Not cached yet: no third-party hotlink. The logo components show their monogram on 404, and the
  // cached high-res logo (fetched above in the background) takes over on later loads.
  return new NextResponse(null, { status: 404, headers: { 'cache-control': 'no-store' } });
}

function decodeURIComponentSafe(s: string): string { try { return decodeURIComponent(s); } catch { return ''; } }
