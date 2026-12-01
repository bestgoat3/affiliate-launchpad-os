import './helpers';
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';

const afterQueue: (() => unknown)[] = [];
vi.mock('next/server', async (orig) => ({ ...(await orig<any>()), after: (fn: () => unknown) => { afterQueue.push(fn); } }));

import { NextRequest } from 'next/server';
import { makePartner, offer } from './helpers';
import { q, one } from '../lib/db';
import { clearLinkCache } from '../lib/tracking';
import { createLink } from '../lib/links';
import {
  parseCompanies, withSubs, brandDomain, pickCompany, publicList, prettifySlug, clearComparisonCaches,
  offerMode, companiesForPage, outboundFor, resolveLp,
} from '../lib/comparison';
import { GET as goGET } from '../app/go/[...path]/route';
import { loadCreatorPage, retiredReplacement, comparisonClickTarget } from '../lib/creator-page';
import { db } from '../lib/db';
import fs from 'node:fs';
import path from 'node:path';

// ---- fixtures: realistic shape of a network comparison page (no real names) ----
const OWNER = 'test-owner-name';
const LP = `https://secure.money.com/lp/savings-accounts/lp/best-high-yield-savings-accounts-${OWNER}?pcuid=abc123`;
function lpHtml(s: { s1?: string | null; s2?: string | null; s3?: string | null }, bid = '111') {
  const qs = (slug: string, url: string) =>
    `/p/${slug}?bidid=${bid}&amp;obv=1&amp;pcuid=abc123&amp;pd=1${s.s1 ? `&amp;s1=${s.s1}` : ''}${s.s2 ? `&amp;s2=${s.s2}` : ''}${s.s3 ? `&amp;s3=${s.s3}` : ''}&amp;skip_rechoose_link=1&amp;url=${encodeURIComponent(url)}&amp;vertical_alias=savings-accounts`;
  return `<!doctype html><html><body><h1>Best High-Yield Savings Accounts</h1><div class="byline">${OWNER}</div>
  <div class="card"><img src="/logos/sofi.png" alt="SoFi logo"><a class="btn" href="${qs('sofi-savings-review', 'https://refer.sofi.com/c/1/2?subid1=T1')}">Visit site</a>
    <a href="${qs('sofi-savings-review', 'https://refer.sofi.com/c/1/2?subid1=T1')}">See more</a></div>
  <div class="card"><h3>American Express</h3><a href="${qs('american-express-personal-savings-accounts-review', 'https://goto.americanexpress.com/c/1')}">Visit site</a></div>
  <div class="card"><a href="${qs('better-legal-review', 'https://shareasale.com/r.cfm?b=1')}">Visit site</a></div>
  <a href="/lp/other">other</a><a href="https://example.com/p/not-money?x=1">x</a>
  </body></html>`;
}

describe('parser', () => {
  const list = parseCompanies(lpHtml({ s1: 'C1', s2: 'maya', s3: 'bio' }));
  it('finds unique companies in page order with absolute /p/ links', () => {
    expect(list.map((c) => c.key)).toEqual(['sofi-savings-review', 'american-express-personal-savings-accounts-review', 'better-legal-review']);
    expect(list.map((c) => c.rank)).toEqual([1, 2, 3]);
    for (const c of list) { const u = new URL(c.outbound); expect(u.host).toBe('secure.money.com'); expect(u.pathname.startsWith('/p/')).toBe(true); expect(c.outbound).not.toContain('&amp;'); }
  });
  it('names from logo alt / heading / slug fallback', () => {
    expect(list[0].name).toBe('SoFi');
    expect(list[1].name).toBe('American Express');
    expect(list[2].name).toBe(prettifySlug('better-legal-review'));
  });
  it('logo domains from the advertiser URL, not affiliate networks', () => {
    expect(list[0].logoDomain).toBe('sofi.com');
    expect(list[1].logoDomain).toBe('americanexpress.com');
    expect(list[2].logoDomain).toBeNull();
    expect(brandDomain('https://shop.example.co.uk/x')).toBe('example.co.uk');
    expect(brandDomain('not a url')).toBeNull();
  });
  it('keeps the sub-IDs the page echoed', () => {
    const u = new URL(list[0].outbound);
    expect([u.searchParams.get('s1'), u.searchParams.get('s2'), u.searchParams.get('s3')]).toEqual(['C1', 'maya', 'bio']);
    expect(u.searchParams.get('pcuid')).toBe('abc123');
  });
  it('withSubs replaces sub-IDs and nothing else', () => {
    const u = new URL(withSubs(list[0].outbound, { s1: 'NEW', s2: 'p2', s3: null }));
    expect(u.searchParams.get('s1')).toBe('NEW'); expect(u.searchParams.get('s2')).toBe('p2'); expect(u.searchParams.has('s3')).toBe(false);
    expect(u.searchParams.get('pcuid')).toBe('abc123'); expect(u.searchParams.get('url')).toContain('sofi.com');
  });
  it('pick by key, then name, then first', () => {
    expect(pickCompany(list, 'american-express-personal-savings-accounts-review')!.rank).toBe(2);
    expect(pickCompany(list, 'nope', 'SoFi')!.key).toBe('sofi-savings-review');
    expect(pickCompany(list, 'nope')!.rank).toBe(1);
    expect(pickCompany([], 'x')).toBeNull();
  });
  it('public list never carries outbound links', () => {
    for (const c of publicList(list)) expect((c as any).outbound).toBeUndefined();
  });
});

// ---- network flow with a mocked fetch ----
const realFetch = globalThis.fetch;
let fetchLog: string[] = [];
let lpDown = false;
let prDown = false;
function installFetch() {
  globalThis.fetch = (async (input: any) => {
    const url = String(input instanceof Request ? input.url : input);
    fetchLog.push(url);
    if (url.startsWith('https://secure.money.com/pr/') && prDown) throw new Error('network down');
    if (url.startsWith('https://secure.money.com/pr/cmp-')) return new Response(null, { status: 302, headers: { location: LP } });
    if (url.startsWith('https://secure.money.com/pr/direct-')) return new Response(null, { status: 302, headers: { location: 'https://www.brand.example/signup' } });
    if (url.startsWith('https://www.brand.example/')) return new Response('ok', { status: 200 });
    if (url.startsWith('https://secure.money.com/lp/')) {
      if (lpDown) throw new Error('network down');
      const u = new URL(url);
      return new Response(lpHtml({ s1: u.searchParams.get('s1'), s2: u.searchParams.get('s2'), s3: u.searchParams.get('s3') }, String(Date.now())), { status: 200, headers: { 'content-type': 'text/html' } });
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
}
afterAll(() => { globalThis.fetch = realFetch; delete process.env.COMPARISON_FETCH; });

let ipN = 0;
const flush = async () => { while (afterQueue.length) await afterQueue.shift()!(); };
async function go(path: string, qs = '') {
  const segs = path.split('/').filter(Boolean);
  const req = new NextRequest(`http://localhost/go/${path}${qs}`, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari', referer: 'https://www.tiktok.com/', 'x-forwarded-for': `10.9.${ipN++ % 250}.1` } });
  const res = await goGET(req, { params: Promise.resolve({ path: segs }) });
  await flush();
  return { status: res.status, location: res.headers.get('location'), body: res.status >= 400 ? await res.text() : '' };
}

describe('comparison redirect (dual tracking)', () => {
  const errors: string[] = [];
  const spy = vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { errors.push(a.map(String).join(' ')); });
  beforeEach(() => { clearLinkCache(); clearComparisonCaches(); afterQueue.length = 0; fetchLog = []; lpDown = false; prDown = false; process.env.COMPARISON_FETCH = 'on'; installFetch(); });

  async function setup(token = 'cmp-1') {
    const p = await makePartner(); const o = await offer('high-yield-savings');
    await q(`update offers set destination_url=$2, destination_mode='auto', visible=true where id=$1`, [o.id, `https://secure.money.com/pr/${token}`]);
    await q(`delete from offer_lp_cache where offer_id=$1`, [o.id]);
    await createLink(p.id, o.id, 'TikTok Bio');
    return { p, o: (await one(`select * from offers where id=$1`, [o.id]))! };
  }

  it('detects comparison vs direct links automatically and caches the result server-side', async () => {
    const { o } = await setup('cmp-2');
    expect(await offerMode(o.id, o.destination_url, 'auto')).toBe('comparison');
    const row = await one(`select lp_url from offer_lp_cache where offer_id=$1`, [o.id]);
    expect(row!.lp_url).toContain('/lp/');
    await q(`update offers set destination_url='https://secure.money.com/pr/direct-1' where id=$1`, [o.id]);
    clearComparisonCaches();
    expect(await offerMode(o.id, 'https://secure.money.com/pr/direct-1', null)).toBe('direct');
    // An explicit 'comparison' whose link is known not to land on a comparison page can't show a list: direct rules apply.
    expect(await offerMode(o.id, 'https://secure.money.com/pr/direct-1', 'comparison')).toBe('direct');
    // ...but an explicit 'comparison' that is not resolved yet is honoured.
    expect(await offerMode(o.id, 'https://secure.money.com/pr/cmp-77', 'comparison')).toBe('comparison');
    expect(await offerMode(o.id, 'https://secure.money.com/pr/cmp-2', 'direct')).toBe('direct');
  });

  it('a shared link (no company) goes to the creator\'s branded page with sub + source, no click yet', async () => {
    const { p, o } = await setup();
    const before = Number((await one(`select count(*) n from clicks where partner_id=$1`, [p.id]))!.n);
    const r = await go(`${p.slug}/${o.slug}/tiktok-bio`, '?utm_source=tiktok');
    expect(r.status).toBe(302);
    const u = new URL(r.location!);
    expect(u.pathname).toBe(`/c/${p.slug}/${o.slug}`);
    expect(u.searchParams.get('sub')).toBe('tiktok-bio');
    expect(u.searchParams.get('src')).toBe('tiktok');
    expect(r.location).not.toContain('/lp/'); expect(r.location).not.toContain(OWNER);
    expect(Number((await one(`select count(*) n from clicks where partner_id=$1`, [p.id]))!.n)).toBe(before);
  });

  it('a provider click records our click and 302s to a fresh /p/ link carrying s1=click, s2=creator, s3=sub', async () => {
    const { p, o } = await setup();
    const r = await go(`${p.slug}/${o.slug}/tiktok-bio`, '?co=american-express-personal-savings-accounts-review&src=tiktok');
    expect(r.status).toBe(302);
    const u = new URL(r.location!);
    expect(u.host).toBe('secure.money.com');
    expect(u.pathname).toBe('/p/american-express-personal-savings-accounts-review');
    const clickId = u.searchParams.get('s1')!;
    expect(u.searchParams.get('s2')).toBe(p.slug);
    expect(u.searchParams.get('s3')).toBe('tiktok-bio');
    const c = await one(`select partner_id, offer_id, source, utm from clicks where id=$1`, [clickId]);
    expect(c).toMatchObject({ partner_id: p.id, offer_id: o.id, source: 'tiktok' });
    expect(c!.utm.co).toBe('american-express-personal-savings-accounts-review');
    // The lp page was fetched WITH our sub-IDs (so the network credits this exact click).
    const lpCall = fetchLog.find((x) => x.includes('/lp/'))!;
    expect(new URL(lpCall).searchParams.get('s1')).toBe(clickId);
    expect(r.location).not.toContain('/lp/'); expect(r.location).not.toContain(OWNER);
  });

  it('falls back to the last cached link with new sub-IDs when the network is slow/down', async () => {
    const { p, o } = await setup();
    await go(`${p.slug}/${o.slug}/tiktok-bio`, '?co=sofi-savings-review');
    lpDown = true;
    const r = await go(`${p.slug}/${o.slug}/tiktok-bio`, '?co=sofi-savings-review');
    expect(r.status).toBe(302);
    const u = new URL(r.location!);
    expect(u.pathname).toBe('/p/sofi-savings-review');
    const clickId = u.searchParams.get('s1')!;
    expect(await one(`select id from clicks where id=$1`, [clickId])).toBeTruthy();
    expect(u.searchParams.get('s2')).toBe(p.slug);
  });

  it('shows a branded try-again page (never the comparison page) when nothing is available', async () => {
    const { p, o } = await setup('cmp-3');
    await offerMode(o.id, o.destination_url, null); // resolved, but the page itself is down
    lpDown = true;
    const r = await go(`${p.slug}/${o.slug}/tiktok-bio`, '?co=sofi-savings-review');
    expect(r.status).toBe(503);
    expect(r.body).toContain('Try again');
    expect(r.body).not.toContain('/lp/'); expect(r.body).not.toContain(OWNER);
  });

  it('page list is public-safe and never leaks', async () => {
    const { o } = await setup();
    const list = (await companiesForPage(o.id, o.destination_url))!;
    expect(list.length).toBe(3);
    expect(JSON.stringify(list)).not.toContain('/lp/');
    expect(JSON.stringify(list)).not.toContain(OWNER);
    expect(JSON.stringify(list)).not.toContain('secure.money.com');
  });

  it('outboundFor never returns anything but a secure.money.com/p/ link', async () => {
    const { o } = await setup();
    const out = await outboundFor(o.id, o.destination_url, 'better-legal-review', { s1: 'x', s2: 'y', s3: 'z' });
    const u = new URL((out as { url: string }).url);
    expect(u.pathname).toBe('/p/better-legal-review');
    expect([u.searchParams.get('s1'), u.searchParams.get('s2'), u.searchParams.get('s3')]).toEqual(['x', 'y', 'z']);
    expect(await outboundFor(o.id, o.destination_url, 'gone-bank-review', { s1: 'x' })).toEqual({ unknownCompany: true });
    expect(await resolveLp(o.id, 'https://not-money.example/pr/x')).toBeNull();
  });

  it("'auto' offers that resolve direct only redirect when link-safe; otherwise a no-redirect upgrade page", async () => {
    const { p, o } = await setup('direct-2');
    const before = Number((await one(`select count(*) n from clicks where partner_id=$1`, [p.id]))!.n);
    const r = await go(`${p.slug}/${o.slug}/tiktok-bio`);
    expect(r.status).toBe(410);
    expect(r.location).toBeNull();
    expect(r.body).toContain('Link being upgraded');
    expect(r.body).not.toContain('secure.money.com');
    expect(Number((await one(`select count(*) n from clicks where partner_id=$1`, [p.id]))!.n)).toBe(before);
    // Catalog readiness follows the cached detection: comparison-detected 'auto' offers are ready, direct-unsafe ones are not.
    const ready = async () => (await one(`select offer_link_ready(o) r from offers o where id=$1`, [o.id]))!.r;
    expect(await ready()).toBe(false);
    await q(`update offers set destination_url='https://secure.money.com/pr/cmp-9' where id=$1`, [o.id]);
    await offerMode(o.id, 'https://secure.money.com/pr/cmp-9', 'auto');
    expect(await ready()).toBe(true);
  });

  // ---- merge-review regressions ----
  const clicks = async (pid: string) => Number((await one(`select count(*) n from clicks where partner_id=$1`, [pid]))!.n);
  const ready = async (id: string) => (await one(`select offer_link_ready(o) r from offers o where id=$1`, [id]))!.r;

  it("'auto' offers keep using a stale comparison resolution when re-resolving fails (and back off instead of blocking)", async () => {
    const { p, o } = await setup('cmp-stale');
    expect(await offerMode(o.id, o.destination_url, 'auto')).toBe('comparison');
    await q(`update offer_lp_cache set resolved_at = now() - interval '30 hours' where offer_id=$1`, [o.id]);
    clearComparisonCaches(); prDown = true; fetchLog = [];
    const r = await go(`${p.slug}/${o.slug}/tiktok-bio`);
    expect(r.status).toBe(302);
    expect(new URL(r.location!).pathname).toBe(`/c/${p.slug}/${o.slug}`);
    expect(fetchLog.filter((x) => x.includes('/pr/')).length).toBe(1);
    const r2 = await go(`${p.slug}/${o.slug}/tiktok-bio`, '?co=sofi-savings-review');
    expect(r2.status).toBe(302);
    expect(new URL(r2.location!).pathname).toBe('/p/sofi-savings-review');
    expect(fetchLog.filter((x) => x.includes('/pr/')).length).toBe(1); // backed off: no second blocking resolve
    expect(await ready(o.id)).toBe(true);
    // The stored resolution was not overwritten by the failure.
    expect((await one(`select lp_url from offer_lp_cache where offer_id=$1`, [o.id]))!.lp_url).toContain('/lp/');
  });

  it("explicit 'comparison' offers whose link resolves direct are not ready and never dead-end on a loading page", async () => {
    const { p, o } = await setup('direct-7');
    await q(`update offers set destination_mode='comparison' where id=$1`, [o.id]);
    expect(await ready(o.id)).toBe(true); // not resolved yet: the admin override is honoured
    await resolveLp(o.id, o.destination_url, { force: true });
    clearComparisonCaches(); clearLinkCache();
    expect(await ready(o.id)).toBe(false);
    const before = await clicks(p.id);
    const r = await go(`${p.slug}/${o.slug}/tiktok-bio`, '?co=sofi-savings-review');
    expect(r.status).toBe(410);
    expect(r.body).toContain('Link being upgraded');
    expect(r.location).toBeNull();
    expect(await clicks(p.id)).toBe(before);
  });

  it("explicit 'comparison' on a money.com URL that is not a /pr/ link is not listed as ready", async () => {
    const { o } = await setup();
    await q(`update offers set destination_mode='comparison', destination_url='https://secure.money.com/p/some-review?x=1' where id=$1`, [o.id]);
    expect(await ready(o.id)).toBe(false);
    await q(`update offers set destination_url='https://www.money.com/best-savings' where id=$1`, [o.id]);
    expect(await ready(o.id)).toBe(false);
    await q(`update offers set destination_url='https://secure.money.com/pr/cmp-55' where id=$1`, [o.id]);
    expect(await ready(o.id)).toBe(true);
  });

  it('an unknown or removed company never sends the visitor to a different provider and records no click', async () => {
    const { p, o } = await setup();
    const before = await clicks(p.id);
    const r = await go(`${p.slug}/${o.slug}/tiktok-bio`, '?co=acme-bank-review');
    expect(r.status).toBe(302);
    const u = new URL(r.location!);
    expect(u.pathname).toBe(`/c/${p.slug}/${o.slug}`);
    expect(u.searchParams.get('sub')).toBe('tiktok-bio');
    expect(await clicks(p.id)).toBe(before);
  });

  it("the main link hands off as main=1, so a sub link named 'main' keeps its own attribution", async () => {
    const { p, o } = await setup();
    await createLink(p.id, o.id, null);
    await createLink(p.id, o.id, 'Main');
    const main = new URL((await go(`${p.slug}/${o.slug}`)).location!);
    expect(main.searchParams.get('main')).toBe('1');
    expect(main.searchParams.has('sub')).toBe(false);
    const sub = new URL((await go(`${p.slug}/${o.slug}/main`)).location!);
    expect(sub.searchParams.get('sub')).toBe('main');
    expect(sub.searchParams.has('main')).toBe(false);
    expect(await comparisonClickTarget(p.id, o as any, null, { main: true })).toEqual({ offerSlug: o.slug, sub: null });
    expect(await comparisonClickTarget(p.id, o as any, null, { sub: 'main' })).toEqual({ offerSlug: o.slug, sub: 'main' });
    // A ?co click through the 'main' sub link is recorded on that link with s3=main.
    const r = await go(`${p.slug}/${o.slug}/main`, '?co=sofi-savings-review');
    const clickId = new URL(r.location!).searchParams.get('s1')!;
    const c = await one(`select l.sub_slug from clicks c join links l on l.id = c.link_id where c.id=$1`, [clickId]);
    expect(c!.sub_slug).toBe('main');
  });

  it('a retired offer redirected into a comparison offer keeps its sub and works with access to the retired offer only', async () => {
    const { p, o } = await setup();
    const a = await offer('business-registration');
    await q(`update offers set redirect_to_offer_id=$2, visible=false where id=$1`, [a.id, o.id]);
    await q(`update partners set offer_access=$2 where id=$1`, [p.id, JSON.stringify([a.id])]);
    await createLink(p.id, a.id, 'TikTok');
    clearLinkCache();
    try {
      const r = await go(`${p.slug}/${a.slug}/tiktok`);
      const u = new URL(r.location!);
      expect(u.pathname).toBe(`/c/${p.slug}/${o.slug}`);
      expect(u.searchParams.get('sub')).toBe('tiktok');
      // The page exists for this partner (only the retired offer is in their access) and buttons go through the retired link.
      expect((await loadCreatorPage(p.slug))!.offers.find((x) => x.id === o.id)).toBeUndefined();
      expect((await retiredReplacement(o.slug, [a.id]))?.id).toBe(o.id);
      const t = await comparisonClickTarget(p.id, o as any, [a.id], { sub: 'tiktok' });
      expect(t).toEqual({ offerSlug: a.slug, sub: 'tiktok' });
      const click = await go(`${p.slug}/${t!.offerSlug}/${t!.sub}`, '?co=sofi-savings-review');
      const cu = new URL(click.location!);
      expect(cu.pathname).toBe('/p/sofi-savings-review');
      expect(cu.searchParams.get('s3')).toBe('tiktok');
      expect(cu.searchParams.get('s2')).toBe(p.slug);
      const c = await one(`select c.offer_id, l.sub_slug from clicks c join links l on l.id = c.link_id where c.id=$1`, [cu.searchParams.get('s1')]);
      expect(c).toMatchObject({ offer_id: o.id, sub_slug: 'tiktok' });
    } finally {
      await q(`update offers set redirect_to_offer_id=null, visible=true where id=$1`, [a.id]);
    }
  });

  it('never logs the comparison page address or the owner name', () => {
    for (const e of errors) { expect(e).not.toContain('/lp/'); expect(e).not.toContain(OWNER); }
    spy.mockRestore();
  });
});

describe('scraped company names', () => {
  it("never use the page title or the publisher's name (owner_name_tokens)", () => {
    const html = `<h1>Karl Yombom's Best Savings Accounts</h1><div class=card><img alt="logo"><span>SoFi</span>
      <a href="/p/sofi-savings-review?bidid=1&amp;url=https%3A%2F%2Fsofi.com">Visit</a></div>
      <div class=card><a href="/p/ally-bank-review?bidid=1">Visit</a></div><footer><img alt="Karl Yombom"> About the author</footer>`;
    const names = parseCompanies(html, ['yombom']).map((c) => c.name);
    expect(names).toEqual([prettifySlug('sofi-savings-review'), prettifySlug('ally-bank-review')]);
    for (const n of names) expect(n.toLowerCase()).not.toContain('yombom');
    // Even without tokens, the page <h1> is never taken as a company name.
    expect(parseCompanies(html)[0].name).toBe(prettifySlug('sofi-savings-review'));
  });
});

describe('schema upgrade from the comparison branch', () => {
  it('applies on a database with the nullable 2-value destination_mode column and NULL rows', async () => {
    const o = await offer('high-yield-savings');
    await q(`update offers set destination_mode='direct' where destination_mode not in ('direct','comparison')`);
    await q(`alter table offers alter column destination_mode drop not null`);
    await q(`alter table offers drop constraint if exists offers_destination_mode_check`);
    await q(`alter table offers add constraint offers_destination_mode_check check (destination_mode in ('direct','comparison'))`);
    await q(`update offers set destination_mode = null where id=$1`, [o.id]);
    await (await db()).exec(fs.readFileSync(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8'));
    expect((await one(`select destination_mode from offers where id=$1`, [o.id]))!.destination_mode).toBe('auto');
    const col = await one(`select is_nullable from information_schema.columns where table_name='offers' and column_name='destination_mode'`);
    expect(col!.is_nullable).toBe('NO');
    await q(`update offers set destination_mode='direct' where id=$1`, [o.id]);
  });
});
