import crypto from 'node:crypto';
import { after, NextResponse, type NextRequest } from 'next/server';
import { logClick, destinationFor, sourceFrom, parseUA, type ResolvedLink } from './tracking';
import { rateLimit } from './ratelimit';
import { offerMode, outboundFor } from './comparison';
import { appUrl } from './settings';
import { isPreviewBot, previewResponse } from './link-preview';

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
function neutral(status = 404, upgrading = false): NextResponse {
  return upgrading
    ? page(status, 'Link being upgraded', 'This offer&#39;s link is being upgraded. Check back soon.')
    : page(status, 'This link is not active', 'The offer behind this link is not available right now.');
}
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

function clickInput(req: NextRequest, link: ResolvedLink, clickId: string, ip: string, utm: Record<string, string>) {
  return {
    link, clickId, ip, ua: req.headers.get('user-agent') ?? '', referrer: req.headers.get('referer') ?? '',
    country: req.headers.get('x-vercel-ip-country') ?? req.headers.get('cf-ipcountry') ?? '',
    region: req.headers.get('x-vercel-ip-country-region') ?? '', utm, src: req.nextUrl.searchParams.get('src'),
  };
}

/**
 * A shared offer link (or an unknown company): the creator's branded comparison page, which records the view and
 * source. No click is recorded here. The main link is passed as main=1 (not sub=main) so a sub link whose slug happens
 * to be "main" keeps its own attribution.
 */
function toBrandedPage(req: NextRequest, link: ResolvedLink, utm: Record<string, string>): NextResponse {
  const sp = req.nextUrl.searchParams;
  const ua = req.headers.get('user-agent') ?? '';
  const u = new URL(`/c/${encodeURIComponent(link.partnerSlug)}/${encodeURIComponent(link.offerSlug)}`, appUrl());
  if (link.subSlug) u.searchParams.set('sub', link.subSlug); else u.searchParams.set('main', '1');
  u.searchParams.set('src', sourceFrom(req.headers.get('referer') ?? '', utm.utm_source, parseUA(ua).browser, ua, sp.get('src')));
  for (const [k, v] of Object.entries(utm)) u.searchParams.set(k, v);
  return NextResponse.redirect(u, { status: 302, headers: { 'cache-control': 'no-store' } });
}

/**
 * Effective routing for a partner link (the link already points at the retired offer's replacement, see tracking.ts):
 *  - comparison (explicit, or 'auto' and the Money.com /pr/ link lands on a comparison page): our branded page, or with
 *    ?co={company} a fresh secure.money.com/p/ link carrying s1=click_id, s2=partner slug, s3=sub. Never the raw
 *    destination and never the network's comparison page.
 *  - direct: redirect only to a confirmed-safe destination (offer_link_safe); otherwise a "Link being upgraded" page.
 * A click row is recorded exactly once per real outbound click; the hand-off to the branded page records none
 * (the page records a view instead).
 */
export async function handleRedirect(req: NextRequest, link: ResolvedLink | null): Promise<NextResponse> {
  const ip = clientIp(req);
  // Link-preview crawlers (iMessage, WhatsApp, Slack, X, ...): a branded Open Graph page, never the redirect and never a click.
  const preview = isPreviewBot(req.headers.get('user-agent'));
  if (!rateLimit(preview ? `preview:${ip}` : `go:${ip}`, preview ? 600 : 120, 60_000)) return new NextResponse('Too many requests', { status: 429 });
  if (!link) return neutral();
  if (link.partnerStatus === 'removed' || link.partnerStatus === 'paused') return neutral(410);
  if (!link.offerUrl && !link.destination) return neutral(410);
  if (preview) return previewResponse(link);
  const sp = req.nextUrl.searchParams;
  const utm = utmFrom(req);
  const clickId = crypto.randomUUID();

  // Offers whose Money.com link lands on a comparison page: never send the visitor there.
  const mode = link.offerUrl ? await offerMode(link.offerId, link.offerUrl, link.mode ?? 'auto', { timeoutMs: 2500 }) : 'direct';
  if (mode === 'comparison') {
    const sub = link.subSlug ?? 'main';
    const co = (sp.get('co') ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80);
    if (!co) return toBrandedPage(req, link, utm);
    const out = await outboundFor(link.offerId, link.offerUrl!, co, { s1: clickId, s2: link.partnerSlug, s3: sub }, 2500);
    if (!out) return tryAgain(req.nextUrl.toString());
    // The company is no longer on the list (stale page / typo): back to the branded list, never a different provider.
    if ('unknownCompany' in out) return toBrandedPage(req, link, utm);
    const input = clickInput(req, link, clickId, ip, { ...utm, co });
    after(() => logClick(input).catch((e) => console.error('click log failed', e)));
    return NextResponse.redirect(out.url, { status: 302, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  }

  // Direct: only confirmed direct brand links (link.destination is empty unless offer_link_safe).
  const dest = await destinationFor(link, clickId);
  if (!dest) return neutral(410, !!link.upgrading);
  const input = clickInput(req, link, clickId, ip, utm);
  // Log after the response is sent so the redirect never waits on the database write.
  after(() => logClick(input).catch((e) => console.error('click log failed', e)));
  return NextResponse.redirect(dest, { status: 302, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer-when-downgrade' } });
}
