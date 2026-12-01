import type { NextRequest } from 'next/server';
import { resolveLink } from '@/lib/tracking';
import { handleRedirect } from '@/lib/redirect';

export const dynamic = 'force-dynamic';

// /go/{partnerSlug}/{offerSlug}[/{subSlug}]
export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  // Next already hands us decoded segments; decoding again turned "%25" / bad escapes into a 500.
  // Decode defensively (raw escapes from some runtimes) and treat anything malformed as an unknown link.
  const segs = path.map((s) => { try { return decodeURIComponent(s).toLowerCase(); } catch { return null; } });
  const [partner, offer, sub] = segs;
  const ok = segs.every((s) => s != null) && path.length <= 3;
  const link = ok && partner && offer ? await resolveLink(partner, offer, sub ?? null) : null;
  return handleRedirect(req, link);
}
