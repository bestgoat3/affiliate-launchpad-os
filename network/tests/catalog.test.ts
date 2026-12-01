import { describe, it, expect, beforeAll } from 'vitest';
import './helpers';
import { q, asPartner } from '../lib/db';
import { seedCatalog, loadCatalog } from '../lib/bootstrap';
import { publicCatalog } from '../lib/public';
import { simulate, tiersFromNetPayouts, SIM_DEFAULTS } from '../lib/simulator';
import { split } from '../lib/money';

async function mkPartner(slug: string, cut = 3000) {
  return (await q(`insert into partners(slug, display_name, email, status, cut_bps) values ($1,$1,$1||'@x.test','active',$2) returning id`, [slug, cut]))[0].id as string;
}

describe('offer catalog', () => {
  beforeAll(async () => { await q('select 1'); });

  it('seeds every company from the sheet, idempotently', async () => {
    const cat = loadCatalog();
    const expected = cat.verticals.reduce((n, v) => n + v.companies.length, 0);
    expect(expected).toBeGreaterThan(100);
    const n1 = Number((await q(`select count(*) n from offer_companies`))[0].n);
    expect(n1).toBe(expected);
    await seedCatalog(await import('../lib/db').then((m) => m.db()));
    await seedCatalog(await import('../lib/db').then((m) => m.db()));
    const n2 = Number((await q(`select count(*) n from offer_companies`))[0].n);
    expect(n2).toBe(expected);
    const zen = (await q(`select c.gross_payout_cents from offer_companies c join offers o on o.id=c.offer_id where o.slug='zenbusiness' and c.company='ZenBusiness'`))[0];
    expect(zen.gross_payout_cents).toBe(70000);
    const br = (await q(`select gross_payout_cents from offers where slug='business-registration'`))[0];
    expect(br.gross_payout_cents).toBe(70000);
    const cc = (await q(`select gross_payout_cents, visible, payout_is_estimate from offers where slug='credit-cards'`))[0];
    expect(cc).toMatchObject({ gross_payout_cents: 53900, payout_is_estimate: false });
  });

  it('never overwrites an admin edit on re-seed', async () => {
    await q(`update offer_companies set gross_payout_cents=12345, edited_at=now(), source='admin' where company='Credit Saint'`);
    await seedCatalog(await import('../lib/db').then((m) => m.db()));
    const r = (await q(`select gross_payout_cents from offer_companies where company='Credit Saint'`))[0];
    expect(r.gross_payout_cents).toBe(12345);
    await q(`update offer_companies set gross_payout_cents=17500, edited_at=null, source='sheet' where company='Credit Saint'`);
  });

  it('partners see net payouts (cut + per-offer override) and net revshare, never the table', async () => {
    const pid = await mkPartner('cat-partner', 3000);
    const gold = (await q(`select id from offers where slug='gold-ira'`))[0].id;
    await q(`insert into partner_offer_rates(partner_id, offer_id, cut_bps) values ($1,$2,2500)`, [pid, gold]);
    const rows: any[] = await asPartner(pid, (t) => t.query(`select * from partner_offer_companies()`));
    const ahg = rows.find((r: any) => r.company === 'American Hartford Gold');
    expect(ahg.net_payout_cents).toBe(split(66500, 2500).net_cents); // override 25%
    const sofi = rows.find((r: any) => r.company === 'SoFi');
    expect(sofi.net_payout_cents).toBe(split(16000, 3000).net_cents); // $112
    const fiveK = rows.find((r: any) => r.company === '5K Funds' && r.offer_slug === 'personal-loan');
    expect(Number(fiveK.net_revshare_pct)).toBeCloseTo(44.1, 5); // 63% x 70%
    // An offer without a tracking link still lists its companies, flagged "link coming soon".
    await q(`update offers set visible=false, destination_url='' where slug='credit-cards'`);
    const later = await asPartner(pid, (t) => t.query(`select * from partner_offer_companies() where offer_slug='credit-cards'`));
    expect(later.length).toBeGreaterThan(40);
    expect(later.every((r: any) => r.has_link === false)).toBe(true);
    await q(`update offers set visible=true, destination_url='https://secure.example.com/pr/test-credit-cards' where slug='credit-cards'`);
    for (const r of rows) { expect(r).not.toHaveProperty('gross_payout_cents'); expect(r).not.toHaveProperty('revshare_pct'); }
    await expect(asPartner(pid, (t) => t.query(`select * from offer_companies`))).rejects.toThrow();
    await expect(asPartner(pid, (t) => t.query(`select gross_payout_cents from offers`))).rejects.toThrow();
  });

  it('public catalog: net at default cut, counts, featured strip, no gross', async () => {
    const c = await publicCatalog();
    expect(c.totals.companies).toBe(loadCatalog().verticals.reduce((n, v) => n + v.companies.length, 0));
    expect(c.totals.verticals).toBe(loadCatalog().verticals.length);
    const zen = c.featured.find((f) => f.company === 'ZenBusiness')!;
    expect(zen.netCents).toBe(49000);
    expect(c.featured[0].company).toBe('OnDeck'); // $1,750 gross -> $1,225 net
    expect(new Set(c.featured.map((f) => f.company)).size).toBe(c.featured.length);
    const json = JSON.stringify(c);
    expect(json).not.toMatch(/gross|cut_bps|revshare_pct/);
    const loans = c.verticals.find((v) => v.slug === 'small-business-loans')!;
    expect(loans.upToNetCents).toBe(122500);
  });

  it('simulator defaults stay credible', () => {
    const tiers = tiersFromNetPayouts([1000, 2000, 2500, 3000, 12000, 20000, 49000]);
    const r = simulate(SIM_DEFAULTS, tiers);
    expect(r.monthlyCents).toBeGreaterThan(50000);
    expect(r.monthlyCents).toBeLessThan(400000);
    expect(r.yearlyCents).toBe(r.monthlyCents * 12);
    expect(simulate({ ...SIM_DEFAULTS, clicks: 0 }, tiers).monthlyCents).toBe(0);
  });
});
