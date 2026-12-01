import crypto from 'node:crypto';
import { after, NextResponse, type NextRequest } from 'next/server';
import { logClick, destinationFor, sourceFrom, parseUA, type ResolvedLink } from './tracking';
import { rateLimit } from './ratelimit';
import { offerMode, outboundFor } from './comparison';
import { appUrl } from './settings';

export function clientIp(req: NextRequest): string {
  return (req.headers.get('x-forwarded-for')?.split(',')[0] ?? req.headers.get('x-real-ip') ?? '0.0.0.0').trim();
}

function page(status: number, title: string, body: string, extra = ''): NextResponse {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#F7F5F2;color:#0E0B1A;font-family:system-ui,sans-serif">
<div style="max-width:420px;padding:24px;text-align:center"><h1 style="font-size:22px;margin:0 0 8px">${title}</h1>
<p style="color:#5b5670;line-height:1.5">${body}</p>${extra}</div></body></html>`;
  return new NextResponse(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
const neutral = (status = 404) => page(status, 'This link is not active', 'The offer behind this link is not available right now.');
function tryAgain(retryUrl: string): NextResponse {
  const safe = retryUrl.replace(/[<>"']/g, '');
  return page(503, 'Almost there', 'We couldn&#39;t open this offer just now. Please try again in a moment.',
    `<a href="${safe}" style="display:inline-block;margin-top:16px;padding:12px 22px;border-radius:999px;background:#5B2EFF;color:#fff;text-decoration:none;font-weight:600">Try again</a>`);
}

function utmFrom(req: NextRequest): Record<string, string> {
  const sp = req.nextUrl.searchParams;
  const utm: Record<string, string> = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) { const v = sp.get(k); if (v) utm[k] = v.slice(0, 120); }
  return utm;
}

export async function handleRedirect(req: NextRequest, link: ResolvedLink | null): Promise<NextResponse> {
  const ip = clientIp(req);
  if (!rateLimit(`go:${ip}`, 120, 60_000)) return new NextResponse('Too many requests', { status: 429 });
  if (!link) return neutral();
  const clickId = crypto.randomUUID();
  const dest = await destinationFor(link, clickId);
  if (!dest) return neutral(410);
  const sp = req.nextUrl.searchParams;
  const utm = utmFrom(req);
  const ua = req.headers.get('user-agent') ?? '';
  const referrer = req.headers.get('referer') ?? '';

  // Offers whose Money.com link lands on a comparison page: never send the visitor there.
  const mode = await offerMode(link.offerId, link.destination, link.destinationMode, { timeoutMs: 2500 });
  if (mode === 'comparison') {
    const sub = link.subSlug ?? 'main';
    const co = (sp.get('co') ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80);
    if (!co) {
      // A shared offer link: show the creator's branded comparison page (it records the view and source).
      const u = new URL(`/c/${encodeURIComponent(link.partnerSlug)}/${encodeURIComponent(link.offerSlug)}`, appUrl());
      u.searchParams.set('sub', sub);
      u.searchParams.set('src', sourceFrom(referrer, utm.utm_source, parseUA(ua).browser, ua, sp.get('src')));
      for (const [k, v] of Object.entries(utm)) u.searchParams.set(k, v);
      return NextResponse.redirect(u, { status: 302, headers: { 'cache-control': 'no-store' } });
    }
    const out = await outboundFor(link.offerId, link.destination, co, { s1: clickId, s2: link.partnerSlug, s3: sub }, 2500);
    if (!out) return tryAgain(req.nextUrl.toString());
    const input = {
      link, clickId, ip, ua, referrer,
      country: req.headers.get('x-vercel-ip-country') ?? req.headers.get('cf-ipcountry') ?? '',
      region: req.headers.get('x-vercel-ip-country-region') ?? '', utm: { ...utm, co }, src: sp.get('src'),
    };
    after(() => logClick(input).catch((e) => console.error('click log failed', e)));
    return NextResponse.redirect(out, { status: 302, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  }

  const input = {
    link, clickId, ip, ua, referrer,
    country: req.headers.get('x-vercel-ip-country') ?? req.headers.get('cf-ipcountry') ?? '',
    region: req.headers.get('x-vercel-ip-country-region') ?? '', utm, src: sp.get('src'),
  };
  // Log after the response is sent so the redirect never waits on the database write.
  after(() => logClick(input).catch((e) => console.error('click log failed', e)));
  return NextResponse.redirect(dest, { status: 302, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer-when-downgrade' } });
}
