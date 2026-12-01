import './helpers';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const afterQueue: (() => unknown)[] = [];
vi.mock('next/server', async (orig) => ({ ...(await orig<any>()), after: (fn: () => unknown) => { afterQueue.push(fn); } }));

import { NextRequest } from 'next/server';
import { makePartner, offer } from './helpers';
import { q, one, asPartner } from '../lib/db';
import { clearLinkCache } from '../lib/tracking';
import { GET as goGET } from '../app/go/[...path]/route';
import { loadCreatorPage } from '../lib/creator-page';

async function go(path: string) {
  const req = new NextRequest(`http://localhost/go/${path}`, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone) Safari', 'x-forwarded-for': '10.9.8.7' } });
  const res = await goGET(req, { params: Promise.resolve({ path: path.split('/') }) });
  while (afterQueue.length) await afterQueue.shift()!();
  return { status: res.status, location: res.headers.get('location'), body: await res.text() };
}
beforeEach(() => { clearLinkCache(); afterQueue.length = 0; });

describe('direct-brand-link safety', () => {
  it('money.com comparison links are unsafe until an admin confirms; partners get a holding page, no click row', async () => {
    const p = await makePartner(); const o = await offer('debt-relief');
    await q(`update offers set destination_url='https://secure.money.com/pr/aaaaaaaaaaaa', link_safe=null, destination_mode='direct', visible=true where id=$1`, [o.id]);
    const before = (await one<{ n: number }>(`select count(*)::int n from clicks where partner_id=$1`, [p.id]))!.n;
    const r = await go(`${p.slug}/debt-relief`);
    expect(r.status).toBe(410);
    expect(r.body).toContain('being upgraded');
    expect((await one<{ n: number }>(`select count(*)::int n from clicks where partner_id=$1`, [p.id]))!.n).toBe(before);
    const cat = await asPartner(p.id, (t) => t.query(`select slug, link_ready from partner_offer_catalog() where slug='debt-relief'`));
    expect(cat[0].link_ready).toBe(false);
    expect((await loadCreatorPage(p.slug))!.offers.some((x) => x.slug === 'debt-relief')).toBe(false);

    await q(`update offers set link_safe=true where id=$1`, [o.id]); clearLinkCache();
    const ok = await go(`${p.slug}/debt-relief`);
    expect(ok.status).toBe(302);
    expect(ok.location).toContain('secure.money.com/pr/aaaaaaaaaaaa');
  });

  it('comparison-mode offers stay usable for partners but never redirect to the raw comparison page', async () => {
    const p = await makePartner(); const o = await offer('personal-loan');
    await q(`update offers set destination_url='https://secure.money.com/pr/bbbbbbbbbbbb', link_safe=null, destination_mode='comparison', visible=true where id=$1`, [o.id]);
    try {
      const cat = await asPartner(p.id, (t) => t.query(`select link_ready from partner_offer_catalog() where slug='personal-loan'`));
      expect(cat[0].link_ready).toBe(true);
      expect((await loadCreatorPage(p.slug))!.offers.some((x) => x.slug === 'personal-loan')).toBe(true);
      const { resolveLink } = await import('../lib/tracking');
      const l = await resolveLink(p.slug, 'personal-loan', null);
      expect(l!.mode).toBe('comparison');
      expect(l!.destination).toBe('');
    } finally { await q(`update offers set destination_mode='direct' where id=$1`, [o.id]); clearLinkCache(); }
  });

  it('a retired offer keeps old links working: they land on the replacement offer and record clicks there', async () => {
    const p = await makePartner();
    const br = await offer('business-registration'); const zen = await offer('zenbusiness');
    await q(`update offers set destination_url='https://secure.example.com/pr/zen', link_safe=true, visible=true where id=$1`, [zen.id]);
    await q(`update offers set visible=false, redirect_to_offer_id=$2 where id=$1`, [br.id, zen.id]);
    try {
      const r = await go(`${p.slug}/business-registration`);
      expect(r.status).toBe(302);
      expect(r.location).toContain('secure.example.com/pr/zen');
      const c = await one(`select offer_id from clicks where partner_id=$1 order by ts desc limit 1`, [p.id]);
      expect(c!.offer_id).toBe(zen.id);
    } finally {
      await q(`update offers set visible=true, redirect_to_offer_id=null where id=$1`, [br.id]);
    }
  });
});
