import './helpers';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const afterQueue: (() => unknown)[] = [];
vi.mock('next/server', async (orig) => ({ ...(await orig<any>()), after: (fn: () => unknown) => { afterQueue.push(fn); } }));

import { NextRequest } from 'next/server';
import { makePartner, offer } from './helpers';
import { q, one } from '../lib/db';
import { clearLinkCache, isBot } from '../lib/tracking';
import { createLink } from '../lib/links';
import { GET as goGET } from '../app/go/[...path]/route';
import { GET as shortGET } from '../app/l/[code]/route';

let ipN = 0;
const flush = async () => { while (afterQueue.length) await afterQueue.shift()!(); };
async function go(path: string, opts: { ua?: string; ip?: string; qs?: string } = {}) {
  const segs = path.split('/').filter(Boolean);
  const req = new NextRequest(`http://localhost/go/${path}${opts.qs ?? ''}`, { headers: { 'user-agent': opts.ua ?? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari', 'x-forwarded-for': opts.ip ?? `172.16.${ipN++ % 250}.${ipN % 250}` } });
  try {
    const res = await goGET(req, { params: Promise.resolve({ path: segs }) });
    await flush();
    return { status: res.status, location: res.headers.get('location') };
  } catch (e: any) { return { status: 500, location: null, error: String(e) }; }
}
beforeEach(() => { clearLinkCache(); afterQueue.length = 0; });

describe('/go redirect', () => {
  it('302 to the stored offer URL with s1=click_id (row written), s2=partner, s3=sub', async () => {
    const p = await makePartner(); const o = await offer();
    await q(`update offers set destination_url='https://secure.example.com/pr/x?aff=9&s1=stale' where id=$1`, [o.id]);
    await createLink(p.id, o.id, 'TikTok Bio');
    const r = await go(`${p.slug}/${o.slug}/tiktok-bio`, { qs: '?utm_source=TikTok&redirect=https://evil.com' });
    expect(r.status).toBe(302);
    const u = new URL(r.location!);
    expect(u.host).toBe('secure.example.com');
    expect(u.searchParams.get('aff')).toBe('9');
    expect(u.searchParams.getAll('s1')).toHaveLength(1);
    const clickId = u.searchParams.get('s1')!;
    expect(u.searchParams.get('s2')).toBe(p.slug);
    expect(u.searchParams.get('s3')).toBe('tiktok-bio');
    const c = (await one(`select c.*, l.sub_slug from clicks c left join links l on l.id=c.link_id where c.id=$1`, [clickId]))!;
    expect(c).toMatchObject({ partner_id: p.id, offer_id: o.id, sub_slug: 'tiktok-bio', is_bot: false, is_unique: true });
    expect(c.utm.source).toBe('tiktok');
    const main = await go(`${p.slug}/${o.slug}`);
    expect(new URL(main.location!).searchParams.get('s3')).toBe('main');
    await q(`update offers set destination_url='https://secure.example.com/pr/test-' || slug where id=$1`, [o.id]);
  });

  it('unknown partner / offer / sub / too many segments -> 404, never redirects', async () => {
    const p = await makePartner(); const o = await offer();
    for (const path of [`nobody/${o.slug}`, `${p.slug}/no-offer`, `${p.slug}/${o.slug}/nosub`, `${p.slug}/${o.slug}/a/b`, `${p.slug}`]) {
      const r = await go(path);
      expect(r.status, path).toBe(404);
      expect(r.location).toBeNull();
    }
  });

  it('malformed percent-encoding in the path returns the neutral page, not a 500', async () => {
    const p = await makePartner(); const o = await offer();
    const r = await go(`${p.slug}/${o.slug}/%E0%A4%A`);
    expect(r.status).toBe(404);
  });

  it('paused / removed partner, hidden offer, no offer access -> 410 and no click row', async () => {
    const o = await offer();
    for (const setup of ['paused', 'removed', 'hidden', 'access'] as const) {
      const p = await makePartner();
      if (setup === 'paused' || setup === 'removed') await q(`update partners set status=$2 where id=$1`, [p.id, setup]);
      if (setup === 'access') await q(`update partners set offer_access='[]'::jsonb where id=$1`, [p.id]);
      if (setup === 'hidden') await q(`update offers set visible=false where id=$1`, [o.id]);
      clearLinkCache();
      const r = await go(`${p.slug}/${o.slug}`);
      if (setup === 'hidden') await q(`update offers set visible=true where id=$1`, [o.id]);
      expect(r.status, setup).toBe(410);
      expect(Number((await one(`select count(*)::int n from clicks where partner_id=$1`, [p.id]))!.n)).toBe(0);
    }
  });

  // NOTE (not a bug on one instance: admin actions call clearLinkCache()). On other server instances a paused
  // partner keeps redirecting for up to the 30s cache TTL. This documents that behaviour.
  it('NOTE: pause without clearLinkCache keeps redirecting until TTL', async () => {
    const p = await makePartner(); const o = await offer();
    expect((await go(`${p.slug}/${o.slug}`)).status).toBe(302);
    await q(`update partners set status='paused' where id=$1`, [p.id]); // as an admin action would (no clearLinkCache here)
    expect((await go(`${p.slug}/${o.slug}`)).status).toBe(302);
    clearLinkCache();
    expect((await go(`${p.slug}/${o.slug}`)).status).toBe(410);
  });

  it('short link /l/{code} works and goes to the same place', async () => {
    const p = await makePartner(); const o = await offer();
    const l = await createLink(p.id, o.id, null);
    const res = await shortGET(new NextRequest(`http://localhost/l/${l.code}`, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/120', 'x-forwarded-for': '9.9.9.9' } }), { params: Promise.resolve({ code: l.code }) });
    await flush();
    expect(res.status).toBe(302);
    expect(new URL(res.headers.get('location')!).searchParams.get('s2')).toBe(p.slug);
  });

  it('unique-click logic: same IP + offer within 24h is not unique; bots are recorded (not dropped)', async () => {
    const p = await makePartner(); const o = await offer();
    const ip = '203.0.113.77';
    const r1 = await go(`${p.slug}/${o.slug}`, { ip });
    const r2 = await go(`${p.slug}/${o.slug}`, { ip });
    const id = (r: any) => new URL(r.location).searchParams.get('s1');
    expect((await one(`select is_unique from clicks where id=$1`, [id(r1)]))!.is_unique).toBe(true);
    expect((await one(`select is_unique from clicks where id=$1`, [id(r2)]))!.is_unique).toBe(false);
    const rb = await go(`${p.slug}/${o.slug}`, { ua: '', ip: '203.0.113.78' });
    expect(rb.status).toBe(302);
    expect((await one(`select is_bot from clicks where id=$1`, [id(rb)]))!.is_bot).toBe(true);
    // a crawler preview from an IP must not make the human's first real click "not unique"
    const rh = await go(`${p.slug}/${o.slug}`, { ip: '203.0.113.78' });
    expect((await one(`select is_unique from clicks where id=$1`, [id(rh)]))!.is_unique).toBe(true);
  });

  it('real phone UAs are not flagged as bots', () => {
    expect(isBot('Mozilla/5.0 (Linux; Android 10; CUBOT X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36')).toBe(false);
  });

  it('click insert failure: visitor still redirected; click lost (postback becomes unattributed)', async () => {
    const p = await makePartner(); const o = await offer();
    const errs = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await q(`alter table clicks add constraint audit_block check (country is distinct from 'ZZ') not valid`);
    try {
      const req = new NextRequest(`http://localhost/go/${p.slug}/${o.slug}`, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/120', 'x-forwarded-for': '198.51.100.1', 'x-vercel-ip-country': 'ZZ' } });
      const res = await goGET(req, { params: Promise.resolve({ path: [p.slug, o.slug] }) });
      expect(res.status).toBe(302);              // response produced before the DB write
      await flush();
      const id = new URL(res.headers.get('location')!).searchParams.get('s1');
      expect(await one(`select id from clicks where id=$1`, [id])).toBeNull();
      expect(errs).toHaveBeenCalled();
    } finally { await q(`alter table clicks drop constraint audit_block`); errs.mockRestore(); }
  });
});
