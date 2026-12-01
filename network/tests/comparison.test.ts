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
function installFetch() {
  globalThis.fetch = (async (input: any) => {
    const url = String(input instanceof Request ? input.url : input);
    fetchLog.push(url);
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
  beforeEach(() => { clearLinkCache(); clearComparisonCaches(); afterQueue.length = 0; fetchLog = []; lpDown = false; process.env.COMPARISON_FETCH = 'on'; installFetch(); });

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
    expect(await offerMode(o.id, 'https://secure.money.com/pr/direct-1', 'comparison')).toBe('comparison');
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
    expect(new URL(out!).pathname).toBe('/p/better-legal-review');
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

  it('never logs the comparison page address or the owner name', () => {
    for (const e of errors) { expect(e).not.toContain('/lp/'); expect(e).not.toContain(OWNER); }
    spy.mockRestore();
  });
});
