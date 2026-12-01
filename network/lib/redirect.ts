import crypto from 'node:crypto';
import { after, NextResponse, type NextRequest } from 'next/server';
import { logClick, destinationFor, type ResolvedLink } from './tracking';
import { rateLimit } from './ratelimit';

export function clientIp(req: NextRequest): string {
  return (req.headers.get('x-forwarded-for')?.split(',')[0] ?? req.headers.get('x-real-ip') ?? '0.0.0.0').trim();
}

function neutral(status = 404, upgrading = false): NextResponse {
  const title = upgrading ? 'Link being upgraded' : 'This link is not active';
  const body = upgrading ? "This offer's link is being upgraded. Check back soon." : 'The offer behind this link is not available right now.';
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#F7F5F2;color:#0E0B1A;font-family:system-ui,sans-serif">
<div style="max-width:420px;padding:24px;text-align:center"><h1 style="font-size:22px;margin:0 0 8px">${title}</h1>
<p style="color:#5b5670;line-height:1.5">${body}</p></div></body></html>`;
  return new NextResponse(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export async function handleRedirect(req: NextRequest, link: ResolvedLink | null): Promise<NextResponse> {
  const ip = clientIp(req);
  if (!rateLimit(`go:${ip}`, 120, 60_000)) return new NextResponse('Too many requests', { status: 429 });
  if (!link) return neutral();
  const clickId = crypto.randomUUID();
  const dest = await destinationFor(link, clickId);
  if (!dest) return neutral(410, !!link.upgrading && link.partnerStatus !== 'removed' && link.partnerStatus !== 'paused');
  const sp = req.nextUrl.searchParams;
  const utm: Record<string, string> = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) { const v = sp.get(k); if (v) utm[k] = v.slice(0, 120); }
  const input = {
    link, clickId, ip, ua: req.headers.get('user-agent') ?? '', referrer: req.headers.get('referer') ?? '',
    country: req.headers.get('x-vercel-ip-country') ?? req.headers.get('cf-ipcountry') ?? '',
    region: req.headers.get('x-vercel-ip-country-region') ?? '', utm, src: sp.get('src'),
  };
  // Log after the response is sent so the redirect never waits on the database write.
  after(() => logClick(input).catch((e) => console.error('click log failed', e)));
  return NextResponse.redirect(dest, { status: 302, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer-when-downgrade' } });
}
