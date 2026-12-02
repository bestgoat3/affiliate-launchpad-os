import { absUrl } from '@/lib/abs-url';
import { NextResponse, type NextRequest } from 'next/server';
import { after } from 'next/server';
import { one, q } from '@/lib/db';
import { createLink } from '@/lib/links';
import { normalizeSource } from '@/lib/sources';

export async function GET(req: NextRequest, ctx: { params: Promise<{ offer: string; partner: string }> }) {
  const { offer, partner } = await ctx.params;
  const r = await one(`select o.id offer_id, p.id partner_id from offers o join partners p on p.slug=$2 where o.slug=$1`, [offer.toLowerCase(), partner.toLowerCase()]);
  if (!r) return NextResponse.redirect(absUrl('/', req));
  await createLink(r.partner_id, r.offer_id, 'bridge', 'Bridge page');
  const source = normalizeSource(req.nextUrl.searchParams.get('src'));
  after(() => q(`insert into page_events(partner_id, offer_id, kind, source, page) values ($1,$2,'cta',$3,'bridge')`, [r.partner_id, r.offer_id, source]).catch(() => undefined));
  const u = absUrl(`/go/${encodeURIComponent(partner)}/${encodeURIComponent(offer)}/bridge`, req);
  u.searchParams.set('src', source);
  // Bridge clicks are tracked as their own sub-link ("bridge") so partners can compare them.
  return NextResponse.redirect(u, { status: 302 });
}
