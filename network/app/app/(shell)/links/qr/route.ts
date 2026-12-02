import { NextResponse, type NextRequest } from 'next/server';
import QRCode from 'qrcode';
import { currentUser } from '@/lib/auth';
import { one, asPartner } from '@/lib/db';
import { linkUrls } from '@/lib/links';
import { appUrl } from '@/lib/settings';

export const dynamic = 'force-dynamic';

/**
 * QR code PNG for one of the signed-in creator's links (?link=<id>) or their profile page (?profile=1).
 *
 * The Links page used to inline every QR as a base64 data URL (twice per link: thumbnail and download). That put
 * ~200 KB of base64 into both the HTML and the RSC payload, so React streamed the payload in many outlined rows that
 * were still arriving after the HTML had parsed. Hydration then reached a row that had not loaded yet, suspended in
 * the middle of the list (there is no Suspense boundary on partner pages, see components/ActionWatchdog.tsx) and
 * resumed on the wrong DOM node: React error #418 and a full client re-render. Serving the images from here keeps the
 * page payload small and lets the browser cache them.
 */
export async function GET(req: NextRequest) {
  const u = await currentUser();
  if (!u || u.role !== 'partner') return new NextResponse('unauthorized', { status: 401 });
  const p = await one<{ id: string; slug: string; status: string }>(`select id, slug, status from partners where user_id=$1`, [u.id]);
  if (!p || p.status === 'removed') return new NextResponse('unauthorized', { status: 401 });

  const sp = req.nextUrl.searchParams;
  let target: string | null = null;
  if (sp.get('profile') === '1') target = `${appUrl()}/c/${p.slug}`;
  else {
    const id = sp.get('link') ?? '';
    if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('bad request', { status: 400 });
    // RLS: a creator can only read their own links.
    const row = await asPartner(p.id, async (t) => (await t.query(
      `select lk.sub_slug, lk.code, o.slug offer_slug from links lk join partner_offer_catalog() o on o.id = lk.offer_id where lk.id = $1`, [id]))[0] as
      { sub_slug: string | null; code: string; offer_slug: string } | undefined);
    if (!row) return new NextResponse('not found', { status: 404 });
    target = (await linkUrls(p.slug, row.offer_slug, row.sub_slug, row.code)).short;
  }

  const png = await QRCode.toBuffer(target, { margin: 1, width: 240, color: { dark: '#0E0B1A', light: '#FFFFFF' } });
  return new NextResponse(new Uint8Array(png), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' },
  });
}
