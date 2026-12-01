import './helpers';
import { describe, it, expect, afterAll } from 'vitest';
import { makePartner, offer } from './helpers';
import { q, one, asPartner } from '../lib/db';
import { syncAbmDay } from '../lib/abm-sync';
import { totals, offerPerformance, rangeFor } from '../lib/admin-data';
import { offerMatcher } from '../lib/abm-network-daily';

const D = '2025-03-04';
const nd = () => q(`select campaign, offer_id, clicks, earnings_cents::int earnings_cents, est_conversions from network_daily where day=$1::date order by campaign`, [D]);

describe('AdsByMoney per-campaign metrics (network_daily)', () => {
  afterAll(async () => {
    // helpers.ts runs Business Registration as a plain offer; put it back for later files.
    await q(`update offers set redirect_to_offer_id = null where slug='business-registration'`);
  });

  it('stores house clicks + estimated conversions per campaign, maps campaigns to offers, idempotent, no double-counted revenue', async () => {
    // Production state: Business Registration is retired and redirects to ZenBusiness.
    await q(`update offers set redirect_to_offer_id=(select id from offers where slug='zenbusiness') where slug='business-registration'`);
    const zen = await offer('zenbusiness');
    const tax = await offer('tax-relief');
    const p = await makePartner();
    const rows = [
      { s1: 'NULL', s2: 'NULL', s3: 'NULL', campaign: 'Business Registration Services', content_unit: 'ZenBusiness Direct Link', clicks: '30', earnings: `$${(zen.gross_payout_cents / 100).toFixed(2)}` },
      { s1: '', s2: '', s3: '', campaign: 'Business Registration Services', content_unit: 'ZenBusiness Direct Link', clicks: 10, earnings: `$${(zen.gross_payout_cents / 100).toFixed(2)}` },
      { s1: null, s2: null, campaign: 'Tax Relief', clicks: '1,200', earnings: (tax.gross_payout_cents * 2) / 100 },
      { s1: 'NULL', s2: 'NULL', campaign: 'Some New Campaign', clicks: 5, earnings: '$10.00' },
      // Creator traffic: already counted by our own click tracking, kept out of network_daily.
      { s1: '', s2: p.slug, campaign: 'Tax Relief', clicks: 7, earnings: '$300.00' },
    ];
    const theirs = zen.gross_payout_cents * 2 + tax.gross_payout_cents * 2 + 1000 + 30000;
    const before = await totals(rangeFor('custom', D, D), false);
    expect(before.cur.network_clicks).toBe(0);

    const r = await syncAbmDay(D, rows);
    expect(r.matched).toBe(true);
    expect(r.theirs_cents).toBe(theirs);
    expect(r.network).toMatchObject({ campaigns: 3, clicks: 1245, est_conversions: 4, unmapped: ['Some New Campaign'] });
    const first = await nd();
    expect(first).toEqual([
      { campaign: 'Business Registration Services', offer_id: zen.id, clicks: 40, earnings_cents: zen.gross_payout_cents * 2, est_conversions: 2 },
      { campaign: 'Some New Campaign', offer_id: null, clicks: 5, earnings_cents: 1000, est_conversions: 0 },
      { campaign: 'Tax Relief', offer_id: tax.id, clicks: 1200, earnings_cents: tax.gross_payout_cents * 2, est_conversions: 2 },
    ]);

    // Re-posting an already synced day (history backfill) refreshes rows without duplicating anything.
    const again = await syncAbmDay(D, rows);
    expect(again.matched).toBe(true);
    expect(await nd()).toEqual(first);
    // A campaign that dropped out of the report is removed for that day.
    await syncAbmDay(D, rows.filter((x) => x.campaign !== 'Some New Campaign'));
    expect((await nd()).map((x: any) => x.campaign)).toEqual(['Business Registration Services', 'Tax Relief']);
    await syncAbmDay(D, rows);

    // Admin overview: clicks and conversions include AdsByMoney house traffic; revenue still equals the report once.
    const t = await totals(rangeFor('custom', D, D), false);
    expect(t.cur.gross).toBe(theirs);
    expect(t.cur.partner_net + t.cur.profit).toBe(t.cur.gross);
    expect(t.cur.network_clicks).toBe(1245);
    expect(t.cur.est_conversions).toBe(4);
    expect(t.cur.clicks).toBe(t.cur.clicks_ours + 1245);
    expect(t.cur.conversions).toBe(t.cur.conversions_ours + 4);

    const offers = await offerPerformance(rangeFor('custom', D, D), false);
    const z = offers.find((o: any) => o.id === zen.id);
    expect(z).toMatchObject({ network_clicks: 40, est_conversions: 2, network_gross: zen.gross_payout_cents * 2 });
    expect(z.clicks).toBe(z.clicks_ours + 40);
    expect(offers.find((o: any) => o.id === 'network-other')).toMatchObject({ clicks: 5, gross: 1000, conversions: 0 });
    // Partner-level Tax Relief ($300) stays in the ledger; house Tax Relief adds on top.
    const tx = offers.find((o: any) => o.id === tax.id);
    expect(tx.network_gross).toBe(tax.gross_payout_cents * 2);
    // Every dollar on the offers table is the report's dollars, once.
    expect(offers.reduce((s: number, o: any) => s + o.gross, 0)).toBe(theirs);

    // Demo view and partners never see it.
    expect((await totals(rangeFor('custom', D, D), true)).cur.network_clicks).toBe(0);
    await expect(asPartner(p.id, (x) => x.query(`select * from network_daily`))).rejects.toThrow();
  });

  it('matches AdsByMoney campaign names loosely', async () => {
    const m = await offerMatcher();
    const id = async (slug: string) => (await one(`select id from offers where slug=$1`, [slug]))!.id;
    expect(m('high-yield savings accounts')?.offerId).toBe(await id('high-yield-savings'));
    expect(m('Gold IRAs')?.offerId).toBe(await id('gold-ira'));
    expect(m('  TAX RELIEF ')?.offerId).toBe(await id('tax-relief'));
    expect(m('', 'Pet Insurance')?.offerId).toBe(await id('pet-insurance'));
    expect(m('Completely Unknown')).toBeNull();
  });
});
