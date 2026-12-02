import { absUrl } from '@/lib/abs-url';
import { NextResponse, type NextRequest } from 'next/server';
import { after } from 'next/server';
import { one } from '@/lib/db';
import { createLink } from '@/lib/links';
import { recordPageEvent } from '@/lib/creator-page';
import { normalizeSource } from '@/lib/sources';

// CTA on a creator profile page: record the CTA, then hand off to the creator's tracked link (sub "profile"),
// carrying the original traffic source so the click is attributed to TikTok/Instagram/etc., not to our own page.
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string; offer: string }> }) {
  const { slug, offer } = await ctx.params;
  const r = await one(`select o.id offer_id, o.slug offer_slug, p.id partner_id, p.slug partner_slug from offers o join partners p on p.slug=$2
    where o.slug=$1 and o.visible and offer_link_ready(o) and p.status='active' and (p.offer_access is null or p.offer_access ? o.id::text)`,
    [offer.toLowerCase(), slug.toLowerCase()]);
  if (!r) return NextResponse.redirect(absUrl(`/c/${encodeURIComponent(slug)}`, req), 302);
  await createLink(r.partner_id, r.offer_id, 'profile', 'Profile page');
  const source = normalizeSource(req.nextUrl.searchParams.get('src'));
  after(() => recordPageEvent(r.partner_id, r.offer_id, 'cta', source).catch(() => undefined));
  const u = absUrl(`/go/${encodeURIComponent(r.partner_slug)}/${encodeURIComponent(r.offer_slug)}/profile`, req);
  u.searchParams.set('src', source);
  return NextResponse.redirect(u, { status: 302, headers: { 'cache-control': 'no-store' } });
}
