import { NextResponse } from 'next/server';
import { one } from './db';
import { appUrl, linkBase } from './settings';
import type { ResolvedLink } from './tracking';

/**
 * Link-preview fetchers (iMessage sends "facebookexternalhit/1.1 Facebot Twitterbot/1.0"). These get a small branded
 * page with Open Graph tags instead of the redirect, and never record a click. Patterns are crawler tokens only, so
 * in-app browsers (FBAN/FBAV, "Twitter for iPhone", "[Pinterest/iOS]", "LinkedInApp") still count as real visitors.
 */
const PREVIEW_RE = new RegExp([
  'facebookexternalhit', String.raw`\bfacebot\b`, 'twitterbot', 'slackbot', 'slack-imgproxy', String.raw`\bwhatsapp\/`, 'telegrambot',
  'linkedinbot', 'discordbot', 'applebot', 'skypeuripreview', 'pinterestbot', String.raw`\bpinterest\/0\.`, 'redditbot', 'embedly',
  'vkshare', 'iframely',
].join('|'), 'i');
export function isPreviewBot(ua: string | null | undefined): boolean { return !!ua && PREVIEW_RE.test(ua); }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Consumer-facing benefit lines only: never payouts, commissions or income claims. */
export function offerPitch(points: unknown, offerName: string, creator: string): string {
  const list = Array.isArray(points) ? points.map((p) => String(p ?? '').trim()).filter(Boolean) : [];
  const clean = list.filter((p) => !/[$€£]|\d+\s*%|payout|commission|income|per (signup|lead|sale)|cpa\b|epc\b/i.test(p));
  const pitch = clean.slice(0, 2).join(' · ');
  return pitch ? `${pitch}.`.replace(/\.\.$/, '.') : `${offerName}, picked by ${creator}. Compare your options on Noblevant.`;
}

/** 200 HTML with Open Graph / Twitter tags for a tracked link. No redirect, no click row. */
export async function previewResponse(link: ResolvedLink): Promise<NextResponse> {
  const r = await one<{ name: string; key_points: unknown; display_name: string }>(
    `select o.name, o.key_points, p.display_name from offers o, partners p where o.id=$1 and p.id=$2`, [link.offerId, link.partnerId]);
  const app = appUrl();
  const creator = r?.display_name ?? 'a Noblevant creator';
  const offerName = r?.name ?? 'A recommended offer';
  const title = `${offerName} · recommended by ${creator}`;
  const desc = offerPitch(r?.key_points, offerName, creator);
  const img = `${app}/og/l/${encodeURIComponent(link.partnerSlug)}/${encodeURIComponent(link.offerSlug)}`;
  const url = `${await linkBase()}/${encodeURIComponent(link.partnerSlug)}/${encodeURIComponent(link.offerSlug)}${link.subSlug ? `/${encodeURIComponent(link.subSlug)}` : ''}`;
  const page = `${app}/c/${encodeURIComponent(link.partnerSlug)}`;
  const m = (p: string, c: string) => `<meta property="${p}" content="${esc(c)}">`;
  const n = (k: string, c: string) => `<meta name="${k}" content="${esc(c)}">`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>${n('description', desc)}${n('robots', 'noindex')}
${m('og:type', 'website')}${m('og:site_name', 'Noblevant')}${m('og:title', title)}${m('og:description', desc)}${m('og:url', url)}
${m('og:image', img)}${m('og:image:secure_url', img)}${m('og:image:type', 'image/png')}${m('og:image:width', '1200')}${m('og:image:height', '630')}${m('og:image:alt', title)}
${n('twitter:card', 'summary_large_image')}${n('twitter:title', title)}${n('twitter:description', desc)}${n('twitter:image', img)}
<link rel="apple-touch-icon" sizes="180x180" href="${app}/apple-touch-icon.png"><link rel="icon" href="${app}/favicon.ico">
</head><body style="margin:0;font-family:system-ui,sans-serif;background:#F7F5F2;color:#0E0B1A">
<main style="max-width:480px;margin:15vh auto;padding:24px;text-align:center"><h1 style="font-size:22px">${esc(title)}</h1>
<p style="color:#5b5670">${esc(desc)}</p><a href="${esc(page)}" style="color:#5B2EFF">See ${esc(creator)}&#39;s picks</a></main></body></html>`;
  return new NextResponse(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', vary: 'user-agent', 'x-robots-tag': 'noindex' } });
}
