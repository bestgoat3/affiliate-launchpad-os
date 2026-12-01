import type { NextRequest } from 'next/server';
import { resolveLink } from '@/lib/tracking';
import { handleRedirect } from '@/lib/redirect';

export const dynamic = 'force-dynamic';

// /go/{partnerSlug}/{offerSlug}[/{subSlug}]
export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const [partner, offer, sub] = path.map((s) => decodeURIComponent(s).toLowerCase());
  const link = partner && offer && path.length <= 3 ? await resolveLink(partner, offer, sub ?? null) : null;
  return handleRedirect(req, link);
}
