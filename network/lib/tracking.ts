import crypto from 'node:crypto';
import { q, one } from './db';
import { getSetting } from './settings';
import { classifySource, refHost } from './sources';

export interface ResolvedLink {
  linkId: string | null;
  partnerId: string;
  partnerSlug: string;
  partnerStatus: string;
  offerId: string;
  offerSlug: string;
  subSlug: string | null;
  destination: string;
  isDemo: boolean;
  /** Offer is live but its link is waiting for a direct brand link (see offer_link_safe). */
  upgrading?: boolean;
  /**
   * Admin setting (offers.destination_mode): 'direct' | 'comparison' | 'auto' (automatic detection via lib/comparison).
   * The effective mode is decided per request by offerMode() in lib/comparison.ts.
   */
  mode?: 'direct' | 'comparison' | 'auto';
  /**
   * SERVER-SIDE ONLY: the offer's stored network URL (set when the offer is visible and the partner may promote it),
   * used to resolve comparison pages. Never redirect to it, render it or log it — direct redirects use `destination`.
   */
  offerUrl?: string;
}

// Small in-memory cache so the redirect never waits on more than one DB round trip, usually zero.
const cache = new Map<string, { v: ResolvedLink | null; at: number }>();
const TTL_MS = 30_000;
export function clearLinkCache(): void { cache.clear(); }

export async function resolveLink(partnerSlug: string, offerSlug: string, subSlug: string | null): Promise<ResolvedLink | null> {
  const key = `p:${partnerSlug}/${offerSlug}/${subSlug ?? ''}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.v;
  const r = await one(
    `select l.id link_id, p.id partner_id, p.slug partner_slug, p.status partner_status, p.is_demo, p.offer_access,
            coalesce(t.id, o.id) offer_id, coalesce(t.slug, o.slug) offer_slug,
            coalesce(t.destination_url, o.destination_url) destination_url, coalesce(t.visible, o.visible) visible,
            case when t.id is null then offer_link_safe(o) else offer_link_safe(t) end link_safe,
            coalesce(t.destination_mode, o.destination_mode) destination_mode, o.id orig_offer_id, l.sub_slug
       from partners p join offers o on o.slug = $2
       left join offers t on t.id = o.redirect_to_offer_id
       left join links l on l.partner_id = p.id and l.offer_id = o.id and l.sub_slug is not distinct from $3
      where p.slug = $1`, [partnerSlug, offerSlug, subSlug]);
  const v = r && (subSlug == null || r.link_id) ? toResolved(r) : null;
  cache.set(key, { v, at: Date.now() });
  return v;
}

export async function resolveCode(code: string): Promise<ResolvedLink | null> {
  const key = `c:${code}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.v;
  const r = await one(
    `select l.id link_id, p.id partner_id, p.slug partner_slug, p.status partner_status, p.is_demo, p.offer_access,
            coalesce(t.id, o.id) offer_id, coalesce(t.slug, o.slug) offer_slug,
            coalesce(t.destination_url, o.destination_url) destination_url, coalesce(t.visible, o.visible) visible,
            case when t.id is null then offer_link_safe(o) else offer_link_safe(t) end link_safe,
            coalesce(t.destination_mode, o.destination_mode) destination_mode, o.id orig_offer_id, l.sub_slug
       from links l join partners p on p.id = l.partner_id join offers o on o.id = l.offer_id
       left join offers t on t.id = o.redirect_to_offer_id where l.code = $1`, [code]);
  const v = r ? toResolved(r) : null;
  cache.set(key, { v, at: Date.now() });
  return v;
}

// An offer can be retired into another (redirect_to_offer_id): old links keep working and land on the new offer.
// Destinations are only used once an admin confirmed they are direct brand links (link_safe); the network's
// comparison pages can show the publisher's own name, so unconfirmed offers send visitors to a holding page.
function toResolved(r: any): ResolvedLink {
  const reachable = !!r.visible && !!r.destination_url && (r.offer_access == null || (r.offer_access as string[]).includes(r.offer_id) || (r.offer_access as string[]).includes(r.orig_offer_id));
  // Direct redirects only for confirmed brand links (offer_link_safe). Whether the visitor goes direct or through our
  // branded comparison page is decided per request (lib/redirect.ts); comparison never uses `destination`.
  const allowed = reachable && !!r.link_safe;
  return {
    linkId: r.link_id, partnerId: r.partner_id, partnerSlug: r.partner_slug, partnerStatus: r.partner_status,
    offerId: r.offer_id, offerSlug: r.offer_slug, subSlug: r.sub_slug ?? null, isDemo: r.is_demo,
    destination: allowed ? r.destination_url : '',
    offerUrl: reachable ? r.destination_url : '',
    upgrading: !!(r.visible && !r.link_safe),
    mode: r.destination_mode === 'comparison' || r.destination_mode === 'direct' ? r.destination_mode : 'auto',
  };
}

/** Only ever redirect to the offer's stored URL; the template can add query params but never change the host. */
export function buildDestination(base: string, template: string, vars: Record<string, string>): string | null {
  let url: URL;
  try { url = new URL(base); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const filled = template.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(vars[k] ?? ''));
  for (const pair of filled.split('&')) {
    if (!pair) continue;
    const [k, ...rest] = pair.split('=');
    const val = decodeURIComponent(rest.join('='));
    if (k && val) url.searchParams.set(decodeURIComponent(k), val);
  }
  return url.toString();
}

// Word-boundary / token patterns only: a bare /bot/ also matched real phones such as "CUBOT X30".
// Link-preview fetchers (WhatsApp, Telegram, Slack, Discord, iMessage via facebookexternalhit/Twitterbot...) stay bots.
const BOT_RE = new RegExp([
  String.raw`\bbot\b`, String.raw`[a-z]bot[\/\-_;]`, String.raw`\+https?:\/\/`, 'crawler', 'crawling', 'spider', 'slurp',
  'googlebot', 'bingbot', 'applebot', 'yandexbot', 'duckduckbot', 'baiduspider', 'petalbot', 'ahrefsbot', 'semrushbot', 'mj12bot', 'dotbot',
  'twitterbot', 'slackbot', 'telegrambot', 'discordbot', 'linkedinbot', 'pinterestbot', 'redditbot', 'facebookbot',
  'facebookexternalhit', 'facebookcatalog', 'meta-externalagent', 'whatsapp', 'skypeuripreview', 'vkshare', 'embedly', 'iframely', 'snapchat-preview',
  'preview', 'headless', 'phantomjs', 'puppeteer', 'playwright', String.raw`\bcurl\/`, String.raw`\bwget\/`, 'python-requests', 'python-urllib', 'httpclient',
  String.raw`\baxios\/`, 'node-fetch', 'go-http', 'okhttp', 'lighthouse', 'uptimerobot', 'pingdom', 'statuscake',
].join('|'), 'i');
export function isBot(ua: string): boolean { return !ua || !ua.trim() || BOT_RE.test(ua); }

export function parseUA(ua: string): { device: string; os: string; browser: string } {
  const device = /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'mobile' : 'desktop';
  const os = /iphone|ipad|ios/i.test(ua) ? 'iOS' : /android/i.test(ua) ? 'Android' : /windows/i.test(ua) ? 'Windows'
    : /mac os|macintosh/i.test(ua) ? 'macOS' : /linux/i.test(ua) ? 'Linux' : 'Other';
  const browser = /instagram/i.test(ua) ? 'Instagram' : /musical_ly|tiktok|bytedance/i.test(ua) ? 'TikTok' : /fban|fbav/i.test(ua) ? 'Facebook'
    : /edg\//i.test(ua) ? 'Edge' : /crios|chrome/i.test(ua) ? 'Chrome' : /fxios|firefox/i.test(ua) ? 'Firefox' : /safari/i.test(ua) ? 'Safari' : 'Other';
  return { device, os, browser };
}

export function hashIp(ip: string): string {
  return crypto.createHash('sha256').update((process.env.IP_HASH_SALT ?? 'dev-salt') + ':' + ip).digest('hex').slice(0, 32);
}

/** Back-compat wrapper; see lib/sources.ts for the full rules. */
export function sourceFrom(referrer: string, utmSource: string | undefined, _browser: string, ua = '', src?: string | null): string {
  return classifySource({ utmSource, src, ua, referrer, ownHosts: ownHosts() });
}

/** Our own hosts: a referrer from these is a hand-off from a bridge/profile page, not a traffic source. */
export function ownHosts(): string[] {
  const hosts: string[] = [];
  for (const u of [process.env.APP_URL, process.env.LINK_BASE]) { const h = u ? refHost(u) : null; if (h) hosts.push(h.replace(/^go\./, '')); }
  return hosts;
}

export interface ClickInput {
  link: ResolvedLink; clickId: string; ip: string; ua: string; referrer: string; country: string; region: string;
  utm: Record<string, string>;
  src?: string | null; // source handed off by our own bridge/profile page (?src=)
}

/** Records the click and runs fraud checks. Called without await from the redirect. */
export async function logClick(c: ClickInput): Promise<void> {
  const ipHash = hashIp(c.ip);
  const ua = parseUA(c.ua);
  const bot = isBot(c.ua);
  const source = sourceFrom(c.referrer, c.utm.utm_source, ua.browser, c.ua, c.src);
  const utm = { ...c.utm, source };
  const dup = await one<{ n: string }>(
    `select count(*) n from clicks where ip_hash=$1 and offer_id=$2 and not is_bot and ts > now() - interval '24 hours'`, [ipHash, c.link.offerId]);
  const recentFromIp = Number(dup?.n ?? 0); // human clicks only: a crawler preview must not make the real visitor non-unique
  await q(
    `insert into clicks (id, link_id, partner_id, offer_id, ip_hash, user_agent, device, os, browser, country, region, referrer, utm, is_unique, is_bot, is_demo, source, referrer_host)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [c.clickId, c.link.linkId, c.link.partnerId, c.link.offerId, ipHash, c.ua.slice(0, 400), ua.device, ua.os, ua.browser,
      c.country || null, c.region || null, c.referrer.slice(0, 500) || null, JSON.stringify(utm), !bot && recentFromIp === 0, bot, c.link.isDemo, source, refHost(c.referrer)]);
  await q(`update partners set last_click_at = now(), first_click_at = coalesce(first_click_at, now()) where id=$1`, [c.link.partnerId]);
  if (bot) await flag('bot_click', c.link.partnerId, c.clickId, `Bot or script user agent: ${c.ua.slice(0, 120)}`);
  if (recentFromIp === 5) await flag('duplicate_ip', c.link.partnerId, c.clickId, `Same IP clicked this offer 6+ times in 24h.`);
  const flood = await one<{ n: string }>(`select count(*) n from clicks where partner_id=$1 and ts > now() - interval '1 minute'`, [c.link.partnerId]);
  if (Number(flood?.n) === 60) await flag('click_flood', c.link.partnerId, c.clickId, '60+ clicks in one minute on this partner.');
  if (utm.source && c.link.offerId) {
    const banned = await one<{ banned_traffic: string[] }>(`select banned_traffic from offers where id=$1`, [c.link.offerId]);
    if (banned?.banned_traffic?.some((b) => b.toLowerCase().includes(String(utm.source).toLowerCase()))) {
      await flag('banned_source', c.link.partnerId, c.clickId, `Traffic from ${utm.source}, which this offer does not allow.`);
    }
  }
}

async function flag(kind: string, partnerId: string, clickId: string, detail: string) {
  await q(`insert into fraud_flags(kind, partner_id, click_id, detail) values ($1,$2,$3,$4)`, [kind, partnerId, clickId, detail]);
}

export async function destinationFor(link: ResolvedLink, clickId: string): Promise<string | null> {
  if (!link.destination || link.partnerStatus === 'removed' || link.partnerStatus === 'paused') return null;
  const tpl = await getSetting<string>('subid_template');
  return buildDestination(link.destination, tpl, {
    click_id: clickId, partner_id: link.partnerId, partner_slug: link.partnerSlug, offer_slug: link.offerSlug, sub_slug: link.subSlug ?? 'main',
  });
}

export function shortCode(): string {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  const b = crypto.randomBytes(7);
  return Array.from(b, (x) => a[x % a.length]).join('');
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40);
}
