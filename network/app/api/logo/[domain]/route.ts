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
  // Not cached yet: no third-party hotlink. Serve a clean monogram (200, so no console errors); the cached
  // high-res logo (fetched above in the background) takes over on later loads.
  const letter = (d.match(/[a-z0-9]/)?.[0] ?? '?').toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1b1730"/><text x="32" y="42" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="30" font-weight="600" fill="#e9e4ff">${letter}</text></svg>`;
  return new NextResponse(svg, { status: 200, headers: { 'content-type': 'image/svg+xml', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } });
}

function decodeURIComponentSafe(s: string): string { try { return decodeURIComponent(s); } catch { return ''; } }
