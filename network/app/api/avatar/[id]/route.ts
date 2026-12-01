import { NextResponse, type NextRequest } from 'next/server';
import { one } from '@/lib/db';
import { getAvatar } from '@/lib/avatars';
import { fallbackAvatar, type Social } from '@/lib/creator-profile';

/** Creator profile photo. Uploaded photo if any, else the Instagram picture (unavatar), else initials. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse('not found', { status: 404 });
  const img = await getAvatar(`partner:${id}`);
  if (img) {
    const etag = `"${img.sha.slice(0, 32)}"`;
    const headers = {
      'Content-Type': img.mime, ETag: etag, 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Content-Disposition': 'inline',
    };
    if (req.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers });
    return new NextResponse(new Uint8Array(img.data), { headers });
  }
  const p = await one<{ display_name: string; socials: Social[] }>(`select display_name, socials from partners where id=$1`, [id]);
  if (!p) return new NextResponse('not found', { status: 404 });
  const fb = fallbackAvatar(p.socials ?? []);
  if (fb) return NextResponse.redirect(fb, { status: 302, headers: { 'Cache-Control': 'public, max-age=3600' } });
  const initials = p.display_name.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'N';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#0E0B1A"/><text x="48" y="58" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="34" font-weight="600" fill="#C9B8FF">${initials}</text></svg>`;
  return new NextResponse(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}
