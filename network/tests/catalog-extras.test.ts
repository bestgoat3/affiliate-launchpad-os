import { describe, it, expect } from 'vitest';
import './helpers';
import { q, asPartner } from '../lib/db';
import { estimateCompanies, per1kClicks, revshareRange } from '../lib/estimates';
import { parseIconLinks, sniffImage, findBestLogo, saveUploadedLogo, refreshLogo, normalizeDomain } from '../lib/logo-fetch';
import { requestOfferAccess, notifyOfferLive, offerRequestInbox, openRequestCount, markRequestsApplied } from '../lib/offer-access';
import { GET as logoRoute } from '../app/api/logo/[domain]/route';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(2000).fill(1)]);
const ICO = new Uint8Array([0, 0, 1, 0, ...new Array(100).fill(1)]);

async function mkPartner(slug: string, status = 'active') {
  return (await q(`insert into partners(slug, display_name, email, status) values ($1,$1,$1||'@x.test',$2) returning id`, [slug, status]))[0].id as string;
}

describe('estimates', () => {
  it('fixed payout shows 90–100% of net', () => {
    const [e] = estimateCompanies([{ company: 'Amex Gold', domain: 'americanexpress.com', action: 'Approved card', net_payout_cents: 30870, net_revshare_pct: null }]);
    expect(e.kind).toBe('fixed');
    expect([e.lowCents, e.highCents]).toEqual([27783, 30870]);
    expect(e.label).toBe('Est. $277.83–$308.70 per approval');
  });
  it('tiered companies show min–max of tiers', () => {
    const rows = [12250, 7350, 4900, 2450, 1225].map((n, i) => ({ company: 'Northwest', domain: 'nw.com', action: `tier ${i}`, net_payout_cents: n, net_revshare_pct: null }));
    const [e] = estimateCompanies(rows);
    expect(e).toMatchObject({ kind: 'tiered', lowCents: 1225, highCents: 12250 });
  });
  it('revshare: loan-amount % vs lead-revenue %, conservative typical ranges', () => {
    expect(revshareRange(1.35)).toEqual([6750, 20250]);  // 1.35% of a $5K–$15K loan
    expect(revshareRange(44.1)).toEqual([882, 2646]);    // 44.1% of $20–$60 lead revenue
    const [e] = estimateCompanies([{ company: '5K Funds', domain: '5kfunds.com', action: 'Revshare', net_payout_cents: null, net_revshare_pct: '44.10' }]);
    expect(e.kind).toBe('revshare');
    expect(e.label).toContain('44.1% of revenue');
  });
  it('per 1,000 clicks prefers the network EPC, else capped conversion rate', () => {
    const est = estimateCompanies([{ company: 'A', domain: 'a.com', action: 'x', net_payout_cents: 10000, net_revshare_pct: null }]);
    expect(per1kClicks({ netEpcLowCents: 280, netEpcHighCents: 420, estimates: est })).toMatchObject({ lowCents: 280000, highCents: 420000 });
    const k = per1kClicks({ estCvr: 0.25, estimates: est })!; // 25% is capped at 3%
    expect(k.highCents).toBe(Math.round(1000 * 0.03 * 9500));
    expect(per1kClicks({ estimates: [] })).toBeNull();
  });
});

describe('logo cache', () => {
  it('parses icon links, best size first, absolute https only', () => {
    const html = `<link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="apple-touch-icon" href="/apple.png" sizes="180x180">
      <link rel="icon" type="image/svg+xml" href="https://cdn.x.com/logo.svg"><link rel="icon" href="http://insecure.com/a.png" sizes="512x512">`;
    const c = parseIconLinks(html, 'https://x.com/');
    expect(c[0].href).toBe('https://cdn.x.com/logo.svg');
    expect(c[1]).toMatchObject({ href: 'https://x.com/apple.png', size: 180 });
    expect(c.find((x) => x.href.startsWith('http://'))).toBeUndefined();
  });
  it('sniffs real image types, rejects html', () => {
    expect(sniffImage(PNG)).toBe('image/png');
    expect(sniffImage(new TextEncoder().encode('<svg xmlns="x"></svg>'))).toBe('image/svg+xml');
    expect(sniffImage(new TextEncoder().encode('<html>nope</html>'))).toBeNull();
    expect(normalizeDomain('https://www.Chase.com/cards')).toBe('chase.com');
    expect(normalizeDomain('localhost')).toBeNull();
  });
  it('prefers the site apple-touch-icon, then google, then duckduckgo', async () => {
    const mk = (map: Record<string, Response>) => (async (u: any) => map[String(u)] ?? new Response('', { status: 404 })) as typeof fetch;
    const site = mk({ 'https://acme.com/': new Response('<link rel="apple-touch-icon" href="/t.png">'), 'https://acme.com/t.png': new Response(PNG) });
    expect((await findBestLogo('acme.com', site))?.source).toBe('apple-touch-icon');
    const g = mk({ 'https://www.google.com/s2/favicons?domain=acme.com&sz=256': new Response(PNG) });
    expect((await findBestLogo('acme.com', g))?.source).toBe('google');
    const ddg = mk({ 'https://icons.duckduckgo.com/ip3/acme.com.ico': new Response(ICO) });
    expect((await findBestLogo('acme.com', ddg))?.source).toBe('duckduckgo');
    expect(await findBestLogo('acme.com', mk({}))).toBeNull();
  });
  it('admin uploads win over automatic refreshes; route serves only catalog domains', async () => {
    await saveUploadedLogo('chase.com', PNG);
    const fetcher = (async () => new Response(ICO)) as unknown as typeof fetch;
    expect(await refreshLogo('chase.com', { fetcher })).toBe('upload-kept');
    const res = await logoRoute(new Request('http://x/api/logo/chase.com') as any, { params: Promise.resolve({ domain: 'chase.com' }) });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('cache-control')).toContain('max-age=604800');
    const unknown = await logoRoute(new Request('http://x/api/logo/evil.example') as any, { params: Promise.resolve({ domain: 'evil.example' }) });
    expect(unknown.status).toBe(404);
    await expect(saveUploadedLogo('chase.com', new TextEncoder().encode('<svg></svg>'))).rejects.toThrow();
  });
  it('partners cannot read the logo cache', async () => {
    const pid = await mkPartner('logo-rls');
    await expect(asPartner(pid, (t) => t.query(`select * from company_logos`))).rejects.toThrow();
  });
});

describe('offer access requests', () => {
  it('request -> dedupe -> owner inbox -> go live -> notify once + links', async () => {
    await q(`insert into users(email, role) values ('owner-req@x.test','owner') on conflict do nothing`);
    const a = await mkPartner('req-a'); const b = await mkPartner('req-b');
    const cc = (await q(`select id from offers where slug='credit-cards'`))[0].id;
    await q(`update offers set network_status='request', visible=false, destination_url='' where id=$1`, [cc]);
    expect(await requestOfferAccess(a, cc)).toBe('created');
    expect(await requestOfferAccess(a, cc)).toBe('exists');
    expect(await requestOfferAccess(b, cc, 'Chase Sapphire Preferred')).toBe('created');
    const inbox = (await offerRequestInbox()).find((r: any) => r.offer_id === cc);
    expect(inbox).toMatchObject({ creators: 2, open: 2 });
    expect(await openRequestCount()).toBeGreaterThan(0);
    const alerts = await q(`select subject from emails where template='owner_alert' and subject like '%want Credit Cards%'`);
    expect(alerts.length).toBe(2);
    // Partner sees only their own request.
    const mine = await asPartner(a, (t) => t.query(`select id, offer_id, status from offer_access_requests`));
    expect(mine.length).toBe(1);
    await markRequestsApplied(cc);
    // Not live yet: nothing happens.
    expect(await notifyOfferLive(cc)).toBe(0);
    await q(`update offers set network_status='live', visible=true, destination_url='https://secure.example.com/pr/cards' where id=$1`, [cc]);
    expect(await notifyOfferLive(cc)).toBe(2);
    expect(await notifyOfferLive(cc)).toBe(0); // idempotent
    const notes = await q(`select partner_id from notifications where kind='offer_live'`);
    expect(new Set(notes.map((n: any) => n.partner_id))).toEqual(new Set([a, b]));
    expect(Number((await q(`select count(*) n from emails where template='offer_live'`))[0].n)).toBe(2);
    expect(Number((await q(`select count(*) n from links where offer_id=$1 and partner_id = any($2::uuid[]) and sub_slug is null`, [cc, [a, b]]))[0].n)).toBe(2);
    expect(await requestOfferAccess(a, cc)).toBe('live');
    expect((await q(`select distinct status from offer_access_requests where offer_id=$1`, [cc])).map((r: any) => r.status)).toEqual(['approved']);
  });
  it('removed partners and offers outside their access are rejected', async () => {
    const r = await mkPartner('req-removed', 'removed');
    const sbl = (await q(`select id from offers where slug='small-business-loans'`))[0].id;
    expect(await requestOfferAccess(r, sbl)).toBe('invalid');
    const lim = await mkPartner('req-limited');
    await q(`update partners set offer_access='[]'::jsonb where id=$1`, [lim]);
    expect(await requestOfferAccess(lim, sbl)).toBe('invalid');
  });
});
