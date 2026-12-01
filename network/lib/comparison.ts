import { q, one } from './db';
import { getSetting } from './settings';

/**
 * Branded comparison pages with dual tracking.
 *
 * Some AdsByMoney "/pr/" links land on a Money.com comparison page ("lp") that prints the publisher's
 * own name. Creators must never be sent there. Instead we:
 *   1. resolve the offer's /pr/ link once (server-side) to its lp URL and keep that URL ONLY in the DB,
 *   2. fetch the lp page server-side when needed, with s1/s2/s3 set, and read the company buttons
 *      (links like /p/{company}-review?...&pcuid=...&s1=..&s2=..&s3=..&url=<advertiser>),
 *   3. render our own branded page per creator, and on click send the visitor straight to the fresh
 *      https://secure.money.com/p/... link: Money.com credits the publisher (with our sub-IDs), and
 *      the visitor never sees the lp page.
 *
 * NEVER render, return to the browser or log the lp URL: it contains the publisher's name.
 */

export const MONEY_HOST = 'secure.money.com';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const LP_TTL_MS = 24 * 3600_000;
const LIST_TTL_MS = 10 * 60_000;
/** After a failed network resolve, use the last known resolution (if any) instead of blocking every click again. */
const FAIL_BACKOFF_MS = 60_000;

export type DestinationMode = 'direct' | 'comparison';
/** offers.destination_mode: an admin override, or 'auto' for automatic detection (NULL is treated as 'auto'). */
export type DestinationSetting = DestinationMode | 'auto';
export interface Subs { s1?: string | null; s2?: string | null; s3?: string | null }
export interface Company { key: string; name: string; logoDomain: string | null; rank: number; outbound: string }
export type PublicCompany = Omit<Company, 'outbound'>;

/** Offline / tests: no outbound network. */
export function networkEnabled(): boolean {
  if (process.env.COMPARISON_FETCH === 'on') return true;
  return process.env.COMPARISON_FETCH !== 'off' && process.env.NODE_ENV !== 'test' && !process.env.VITEST;
}

export function isMoneyPr(url: string | null | undefined): boolean {
  try { const u = new URL(String(url)); return u.hostname === MONEY_HOST && u.pathname.startsWith('/pr/'); } catch { return false; }
}
export function isLpUrl(url: string | null | undefined): boolean {
  try { const u = new URL(String(url)); return u.hostname === MONEY_HOST && u.pathname.startsWith('/lp/'); } catch { return false; }
}

// ---------- pure helpers (unit tested) ----------

const decodeEntities = (s: string) => s.replace(/&amp;/g, '&').replace(/&#x2F;/gi, '/').replace(/&#47;/g, '/').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const stripTags = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Replace (or add) s1/s2/s3 on a URL; leaves everything else untouched. */
export function withSubs(url: string, subs: Subs): string {
  const u = new URL(url);
  for (const k of ['s1', 's2', 's3'] as const) {
    const v = subs[k];
    if (v) u.searchParams.set(k, String(v).slice(0, 100)); else u.searchParams.delete(k);
  }
  return u.toString();
}

export function prettifySlug(slug: string): string {
  return slug.replace(/-review(s)?$/, '').replace(/-(personal|business)?-?(savings|checking|accounts?|loans?|cards?)$/, '')
    .split('-').filter(Boolean).map((w) => (w.length <= 3 && /^[a-z]+$/.test(w) && !['and', 'of', 'the', 'for'].includes(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ') || slug;
}

// Affiliate networks / redirectors whose host says nothing about the brand.
const NETWORK_HOSTS = /(shareasale|impact|sjv\.io|pxf\.io|ojrq\.net|7eer\.net|evyy\.net|anrdoezrs|dpbolvw|jdoqocy|kqzyfj|tkqlhce|awin1|linksynergy|prf\.hn|go2cloud|hasoffers|tradedoubler|cj\.com|clickbank|partnerize|rakuten|flexlinks|avantlink|refersion|everflow|tune\.com|trk\.|track\.|click\.|go\.)/i;

/** Brand domain from an advertiser tracking URL, e.g. refer.sofi.com -> sofi.com; null for network redirectors. */
export function brandDomain(advertiserUrl: string | null | undefined): string | null {
  if (!advertiserUrl) return null;
  let host: string;
  try { host = new URL(advertiserUrl).hostname.toLowerCase(); } catch { return null; }
  if (NETWORK_HOSTS.test(host)) return null;
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  const two = parts.slice(-2).join('.');
  return /^(co|com|org|net)\.[a-z]{2}$/.test(two) ? parts.slice(-3).join('.') : two;
}

/** True when a scraped name contains one of the publisher's own name words (owner_name_tokens). */
export function hasBlockedToken(text: string, blocked: string[]): boolean {
  const hay = text.toLowerCase();
  return blocked.some((t) => { const k = t.trim().toLowerCase(); return k.length >= 3 && hay.includes(k); });
}

function nameNear(html: string, from: number, idx: number, until: number, blocked: string[]): string | null {
  // Only look inside this company's own card: after the previous company's link, before the next one.
  const before = html.slice(Math.max(from, idx - 2500), idx);
  const after = html.slice(idx, Math.min(until, idx + 1500));
  const bad = /^(logo|icon|image|badge|stars?|rating|arrow|money|visit site|see more)$/i;
  const clean = (t: string) => stripTags(t).replace(/\s*(logo|image)$/i, '').trim();
  const cands: { pos: number; text: string }[] = [];
  for (const m of before.matchAll(/<img[^>]*\balt="([^"]{2,80})"/gi)) cands.push({ pos: m.index ?? 0, text: clean(m[1]) });
  // h2-h6 only: the page's <h1> is its title (and can carry the publisher's name), never a company name.
  for (const m of before.matchAll(/<h([2-6])[^>]*>([\s\S]{1,200}?)<\/h\1>/gi)) cands.push({ pos: m.index ?? 0, text: clean(m[2]) });
  for (const m of before.matchAll(/data-(?:company|brand|name)="([^"]{2,60})"/gi)) cands.push({ pos: m.index ?? 0, text: clean(m[1]) });
  const usable = (t: string) => !!t && t.length <= 60 && !bad.test(t) && !hasBlockedToken(t, blocked);
  const ok = cands.filter((c) => usable(c.text)).sort((a, b) => b.pos - a.pos);
  if (ok.length) return ok[0].text;
  const alt = after.match(/<img[^>]*\balt="([^"]{2,80})"/i);
  if (alt) { const t = clean(alt[1]); if (usable(t)) return t; }
  return null;
}

/**
 * Parse the lp page's company buttons. Unique per company, in page order. Outbound links are absolute.
 * `blocked` = owner_name_tokens: a name containing one of them is replaced by the prettified company slug.
 */
export function parseCompanies(html: string, blocked: string[] = []): Company[] {
  const out: Company[] = [];
  const seen = new Set<string>();
  const re = /href=["']((?:https:\/\/secure\.money\.com)?\/p\/([a-z0-9-]+)\?[^"']+)["']/gi;
  const all = [...html.matchAll(re)];
  let prevEnd = 0;
  let prevKey = '';
  for (let i = 0; i < all.length; i++) {
    const m = all[i];
    const key = m[2].toLowerCase();
    const idx = m.index ?? 0;
    const from = key === prevKey ? 0 : prevEnd;
    if (key !== prevKey) { prevKey = key; }
    prevEnd = idx + m[0].length;
    if (seen.has(key)) continue;
    const next = all.slice(i + 1).find((x) => x[2].toLowerCase() !== key);
    const until = next?.index ?? html.length;
    let abs: URL;
    try { abs = new URL(decodeEntities(m[1]), `https://${MONEY_HOST}`); } catch { continue; }
    if (abs.hostname !== MONEY_HOST || !abs.pathname.startsWith('/p/')) continue;
    seen.add(key);
    let name = nameNear(html, from, idx, until, blocked) ?? prettifySlug(key);
    if (hasBlockedToken(name, blocked)) name = prettifySlug(key);
    if (hasBlockedToken(name, blocked)) name = 'Provider';
    out.push({ key, name, logoDomain: brandDomain(abs.searchParams.get('url')), rank: out.length + 1, outbound: abs.toString() });
  }
  return out;
}

export function pickCompany(list: Company[], key: string | null | undefined, name?: string | null): Company | null {
  if (!list.length) return null;
  const k = (key ?? '').toLowerCase();
  return list.find((c) => c.key === k)
    ?? (name ? list.find((c) => c.name.toLowerCase() === name.toLowerCase()) : undefined)
    ?? list[0];
}

export function publicList(list: Company[]): PublicCompany[] {
  return list.map(({ outbound: _o, ...c }) => c);
}

// ---------- network ----------

async function timedFetch(url: string, ms: number, init: RequestInit = {}): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal, headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', 'accept-language': 'en-US,en;q=0.9', ...(init.headers ?? {}) } });
  } finally { clearTimeout(t); }
}

/** Follow a /pr/ link's redirects (max 5 hops). Returns the lp URL, or null if it goes anywhere else (direct). */
export async function followToLp(prUrl: string, timeoutMs = 8000): Promise<{ lp: string | null; final: string | null }> {
  let cur = prUrl;
  const deadline = Date.now() + timeoutMs;
  for (let hop = 0; hop < 5; hop++) {
    const left = deadline - Date.now();
    if (left <= 0) throw new Error('timeout');
    const r = await timedFetch(cur, left, { redirect: 'manual' });
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) {
      const next = new URL(loc, cur).toString();
      if (isLpUrl(next)) return { lp: next, final: next };
      cur = next;
      continue;
    }
    return { lp: isLpUrl(cur) ? cur : null, final: cur };
  }
  return { lp: null, final: cur };
}

// ---------- caches ----------

const lpMem = new Map<string, { lp: string | null; at: number; destination: string }>();
const listMem = new Map<string, { list: PublicCompany[]; at: number }>();
const outMem = new Map<string, { list: Company[]; at: number }>();
const failMem = new Map<string, number>();
export function clearComparisonCaches(): void { lpMem.clear(); listMem.clear(); outMem.clear(); failMem.clear(); lpFailedAt.clear(); sweepFailedAt = 0; }

/**
 * The offer's lp URL (cached 24h in memory + DB), or null when the offer's link is direct.
 * When a re-resolve fails (slow/down network) the last stored resolution is used, however old, so a missed refresh
 * never turns a comparison offer into a dead link; failures back off for a minute so clicks don't keep blocking.
 * `undefined` = unknown (never resolved, and resolving is not possible/failed) — callers treat it as direct.
 */
export async function resolveLp(offerId: string, destination: string, opts: { force?: boolean; timeoutMs?: number; allowNetwork?: boolean } = {}): Promise<string | null | undefined> {
  if (!isMoneyPr(destination)) return null;
  const mem = lpMem.get(offerId);
  if (!opts.force && mem && mem.destination === destination && Date.now() - mem.at < LP_TTL_MS) return mem.lp;
  let stale: string | null | undefined;
  if (!opts.force) {
    const row = await one<{ lp_url: string | null; resolved_at: string; destination: string }>(
      `select lp_url, resolved_at, destination from offer_lp_cache where offer_id=$1`, [offerId]);
    if (row && row.destination === destination) {
      if (Date.now() - new Date(row.resolved_at).getTime() < LP_TTL_MS) {
        lpMem.set(offerId, { lp: row.lp_url, at: new Date(row.resolved_at).getTime(), destination });
        return row.lp_url;
      }
      stale = row.lp_url;
    }
    if (!(opts.allowNetwork ?? networkEnabled())) return stale; // stale but usable offline
    if (Date.now() - (failMem.get(offerId) ?? 0) < FAIL_BACKOFF_MS) return stale;
  } else if (!(opts.allowNetwork ?? networkEnabled())) return undefined;
  try {
    const { lp } = await followToLp(destination, opts.timeoutMs ?? 8000);
    await q(`insert into offer_lp_cache(offer_id, destination, lp_url, resolved_at) values ($1,$2,$3,now())
      on conflict (offer_id) do update set destination=excluded.destination, lp_url=excluded.lp_url, resolved_at=now()`, [offerId, destination, lp]);
    lpMem.set(offerId, { lp, at: Date.now(), destination });
    failMem.delete(offerId);
    return lp;
  } catch {
    failMem.set(offerId, Date.now());
    console.error('comparison: could not resolve offer link', offerId); // never log the URL
    return opts.force ? undefined : stale;
  }
}

/**
 * Effective mode: an explicit admin choice ('direct' | 'comparison') wins; 'auto' (or NULL) = comparison iff the /pr/
 * link resolves to an lp page. Unknown resolution counts as direct, and direct only ever redirects to a link-safe URL.
 * An explicit 'comparison' whose /pr/ link is known to land somewhere other than an lp page (stored resolution = direct)
 * cannot show a comparison list, so it is treated as direct (link-safe redirect, else the "being upgraded" page).
 */
export async function offerMode(offerId: string, destination: string, explicit: string | null | undefined, opts: { allowNetwork?: boolean; timeoutMs?: number } = {}): Promise<DestinationMode> {
  if (explicit === 'direct') return 'direct';
  if (!isMoneyPr(destination)) return 'direct';
  if (explicit === 'comparison') return (await resolveLp(offerId, destination, { allowNetwork: false })) === null ? 'direct' : 'comparison';
  const lp = await resolveLp(offerId, destination, opts);
  return lp ? 'comparison' : 'direct';
}

/** Fresh company list (with outbound links carrying our sub-IDs) straight from the lp page. */
export async function fetchCompanies(offerId: string, destination: string, subs: Subs, timeoutMs = 2500): Promise<Company[]> {
  if (!networkEnabled()) return [];
  const t0 = Date.now();
  const lp = await resolveLp(offerId, destination, { timeoutMs: Math.min(timeoutMs, 3000) });
  if (!lp) return [];
  const left = Math.max(400, timeoutMs - (Date.now() - t0));
  const r = await timedFetch(withSubs(lp, subs), left);
  if (!r.ok) throw new Error(`lp ${r.status}`);
  const blocked = (await getSetting<string[]>('owner_name_tokens').catch(() => [])) ?? [];
  const list = parseCompanies(await r.text(), blocked);
  if (list.length) {
    outMem.set(offerId, { list, at: Date.now() });
    listMem.set(offerId, { list: publicList(list), at: Date.now() });
  }
  return list;
}

/** Cached public list for rendering (no outbound links). Fetches when cold, within the time budget. */
export async function companiesForPage(offerId: string, destination: string, timeoutMs = 2500): Promise<PublicCompany[] | null> {
  const hit = listMem.get(offerId);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.list;
  try {
    const list = await fetchCompanies(offerId, destination, {}, timeoutMs);
    return list.length ? publicList(list) : (hit?.list ?? null);
  } catch {
    console.error('comparison: company list fetch failed', offerId);
    return hit?.list ?? null;
  }
}

/** Last outbound links we saw (server-side only), used when a fresh fetch fails during a click. */
export function cachedOutbound(offerId: string): Company[] {
  const hit = outMem.get(offerId);
  return hit && Date.now() - hit.at < LIST_TTL_MS ? hit.list : [];
}

export type Outbound = { url: string } | { unknownCompany: true } | null;

/**
 * Where a click on company `key` should go: a fresh secure.money.com/p/ link, else the last cached one, always with
 * s1/s2/s3 set to exactly `subs`. `{ unknownCompany }` when the list is known but has no such company (stale page or
 * typo: never swap in a different provider); null when no list is available. Never the lp page.
 */
export async function outboundFor(offerId: string, destination: string, key: string | null, subs: Subs, timeoutMs = 2500): Promise<Outbound> {
  let list: Company[] = [];
  try { list = await fetchCompanies(offerId, destination, subs, timeoutMs); } catch { console.error('comparison: fresh fetch failed', offerId); }
  if (!list.length) list = cachedOutbound(offerId);
  if (!list.length) return null;
  const k = (key ?? '').toLowerCase();
  const pick = k ? list.find((c) => c.key === k) : list[0];
  if (!pick) return { unknownCompany: true };
  const url = withSubs(pick.outbound, subs);
  const u = new URL(url);
  return u.hostname === MONEY_HOST && u.pathname.startsWith('/p/') ? { url } : null;
}

/** Comparison status for the admin, without the lp path (never shown). Retired offers (redirected to another) are left out. */
export async function comparisonStatus(): Promise<{ offer_id: string; slug: string; name: string; explicit: string | null; resolved: 'comparison' | 'direct' | 'unknown'; resolved_at: string | null; companies: number | null; checking: boolean }[]> {
  const rows = await q(`select o.id offer_id, o.slug, o.name, o.destination_url, o.destination_mode explicit, c.lp_url, c.resolved_at
    from offers o left join offer_lp_cache c on c.offer_id=o.id and c.destination=o.destination_url
    where o.destination_url like 'https://secure.money.com/pr/%' and o.redirect_to_offer_id is null order by o.sort, o.name`);
  return rows.map((r) => ({
    offer_id: r.offer_id, slug: r.slug, name: r.name, explicit: r.explicit === 'direct' || r.explicit === 'comparison' ? r.explicit : null,
    resolved: r.resolved_at ? (r.lp_url ? 'comparison' : 'direct') : 'unknown',
    resolved_at: r.resolved_at ?? null, companies: listMem.get(r.offer_id)?.list.length ?? null,
    checking: !r.resolved_at && (lpChecking.has(r.offer_id) || (networkEnabled() && !recentlyFailed(r.offer_id))),
  }));
}

/** Scheduler (daily): keep every live Money.com offer's resolution fresh. Returns how many were checked. */
export async function refreshAllLp(): Promise<number> {
  if (!networkEnabled()) return 0;
  const rows = await q<{ id: string; destination_url: string }>(`select id, destination_url from offers
    where destination_url like 'https://secure.money.com/pr/%' and redirect_to_offer_id is null`);
  let n = 0;
  for (const r of rows) { if ((await resolveLp(r.id, r.destination_url, { force: true })) !== undefined) n++; }
  return n;
}

const lpChecking = new Set<string>();
const lpFailedAt = new Map<string, number>();
const SWEEP_RETRY_MS = 10 * 60_000;
let sweepFailedAt = 0; // a whole sweep that errored (e.g. database down): back off so the admin page stops auto-refreshing
const recentlyFailed = (id: string) => Date.now() - Math.max(lpFailedAt.get(id) ?? 0, sweepFailedAt) < SWEEP_RETRY_MS;
let lpSweep: Promise<number> | null = null;

/**
 * Check every live Money.com offer that has never been checked, or whose link changed since its last check.
 * Safe to call often (page loads, the hourly job): one sweep at a time, and offers already checked are skipped.
 */
export function refreshMissingLp(): Promise<number> {
  if (!networkEnabled()) return Promise.resolve(0);
  if (lpSweep) return lpSweep;
  lpSweep = (async () => {
    const rows = await q<{ id: string; destination_url: string }>(`select o.id, o.destination_url from offers o
      where o.destination_url like 'https://secure.money.com/pr/%' and o.redirect_to_offer_id is null
        and not exists (select 1 from offer_lp_cache c where c.offer_id=o.id and c.destination=o.destination_url)
      order by o.sort, o.name`);
    const todo = rows.filter((r) => !recentlyFailed(r.id));
    todo.forEach((r) => lpChecking.add(r.id));
    let n = 0;
    for (const r of todo) {
      try {
        if ((await resolveLp(r.id, r.destination_url, { force: true })) !== undefined) { n++; lpFailedAt.delete(r.id); } else lpFailedAt.set(r.id, Date.now());
      } finally { lpChecking.delete(r.id); }
    }
    return n;
  })().catch((e) => { sweepFailedAt = Date.now(); console.error('comparison: background check failed', String(e?.message ?? e)); return 0; })
    .finally(() => { lpSweep = null; lpChecking.clear(); });
  return lpSweep;
}

/** Start the check above without waiting for it (admin page loads). */
export function startLpCheck(): void { void refreshMissingLp(); }
