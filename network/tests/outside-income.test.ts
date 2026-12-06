import './helpers';
import { describe, it, expect } from 'vitest';
import { q, one } from '../lib/db';
import { makePartner, offer, setPosting } from './helpers';
import { recordOutsideIncome } from '../lib/outside-income';
import { partnerOverview, breakdown } from '../lib/partner-data';
import { wipeDemo } from '../lib/demo';

describe('owner outside income', () => {
  it('lands in the owner portal exactly and stays out of network totals', async () => {
    await setPosting('next_day');
    const p = await makePartner({ cut: 0 });
    await q(`update partners set is_owner=true where id=$1`, [p.id]);
    const o = (await one(`select * from offers where slug='high-yield-savings'`)) ?? await offer();
    await recordOutsideIncome({ partnerId: p.id, offerId: o.id, network: 'MaxBounty', month: '2026-11', clicks: 427, conversions: 138,
      totalCents: 2206439, key: `ext:test:${p.id}`, adminId: null, adminEmail: 'x@test' });
    const sum = await one<{ g: number; n: number }>(`select sum(net_cents)::int g, count(*)::int n from ledger where partner_id=$1`, [p.id]);
    expect(sum).toEqual({ g: 2206439, n: 138 });
    const c = await one<{ n: number; lo: string; hi: string }>(`select count(*)::int n, min(ts at time zone report_tz())::date::text lo, max(ts at time zone report_tz())::date::text hi from clicks where partner_id=$1`, [p.id]);
    expect(c).toEqual({ n: 427, lo: '2026-11-01', hi: '2026-11-30' });
    const out = await one<{ n: number }>(`select count(*)::int n from conversions where partner_id=$1 and (occurred_at at time zone report_tz())::date not between '2026-11-01' and '2026-11-30'`, [p.id]);
    expect(out!.n).toBe(0);
    const ov: any = await partnerOverview(p.id);
    expect(ov.earn.lifetime).toBe(2206439);
    expect(ov.earn.paid).toBe(2206439);
    expect(ov.earn.approved).toBe(0);
    const net = await one<{ g: number }>(`select coalesce(sum(net_cents),0)::int g from ledger where not is_demo and partner_id=$1`, [p.id]);
    expect(net!.g).toBe(0);
    await wipeDemo();
    const kept = await one<{ n: number }>(`select count(*)::int n from ledger where partner_id=$1`, [p.id]);
    expect(kept!.n).toBe(138);
    expect((await breakdown(p.id, 'offer', "'2026-11-01'::timestamptz")).length).toBeGreaterThan(0);
  });
});

describe('owner AdsByMoney house import', () => {
  it('copies the month to the cent, day by day, and never touches network totals', async () => {
    const { importHouseMonth, houseMonthSummary } = await import('../lib/outside-income');
    const p = await makePartner({ cut: 0 });
    await q(`update partners set is_owner=true where id=$1`, [p.id]);
    const o = (await one(`select * from offers where slug='high-yield-savings'`)) ?? await offer();
    await q(`delete from network_daily where day between '2031-03-01' and '2031-03-31'`);
    await q(`insert into network_daily(day, campaign, offer_id, clicks, earnings_cents, est_conversions) values
      ('2031-03-02','HYSA',$1,40,32000,2), ('2031-03-02','Mystery',null,5,1234,0), ('2031-03-15','HYSA',$1,9,0,0), ('2031-03-31','HYSA',$1,3,16001,0)`, [o.id]);
    const before = await one<{ g: number }>(`select coalesce(sum(net_cents),0)::int g from ledger where not is_demo`);
    const sum = await importHouseMonth({ partnerId: p.id, month: '2031-03', adminId: null, adminEmail: 'x@test' });
    expect(sum).toMatchObject({ totalCents: 49235, clicks: 57, conversions: 4, noOfferCents: 1234, noOfferClicks: 5 });
    const led = await one<{ g: number; n: number }>(`select sum(net_cents)::int g, count(*)::int n from ledger where partner_id=$1`, [p.id]);
    expect(led).toEqual({ g: 49235, n: 4 });
    const byDay = await q<{ d: string; g: number }>(`select to_char(occurred_at at time zone report_tz(), 'YYYY-MM-DD') d, sum(gross_cents)::int g
      from conversions where partner_id=$1 group by 1 order by 1`, [p.id]);
    expect(byDay).toEqual([{ d: '2031-03-02', g: 33234 }, { d: '2031-03-31', g: 16001 }]);
    const clicks = await one<{ n: number }>(`select count(*)::int n from clicks where partner_id=$1`, [p.id]);
    expect(clicks!.n).toBe(52); // the 5 clicks with no matching offer can't be stored as clicks
    const pay = await one<{ a: number; n: number }>(`select sum(amount_cents)::int a, count(*)::int n from payouts where partner_id=$1`, [p.id]);
    expect(pay).toEqual({ a: 49235, n: 1 });
    const after = await one<{ g: number }>(`select coalesce(sum(net_cents),0)::int g from ledger where not is_demo`);
    expect(after!.g).toBe(before!.g);
    await expect(importHouseMonth({ partnerId: p.id, month: '2031-03', adminId: null, adminEmail: 'x@test' })).rejects.toThrow('dup');
    expect((await houseMonthSummary('2031-03')).totalCents).toBe(49235);
  });
});

describe('clicks-only outside entry', () => {
  it('adds clicks with no money and no payout', async () => {
    const p = await makePartner({ cut: 0 });
    const o = (await one(`select * from offers where slug='high-yield-savings'`)) ?? await offer();
    await recordOutsideIncome({ partnerId: p.id, offerId: o.id, network: 'AdsByMoney extra clicks', month: '2026-11', clicks: 27, conversions: 0,
      totalCents: 0, key: `ext:c:${p.id}`, adminId: null, adminEmail: 'x' });
    expect((await one<{ n: number }>(`select count(*)::int n from clicks where partner_id=$1`, [p.id]))!.n).toBe(27);
    expect((await one<{ n: number }>(`select count(*)::int n from ledger where partner_id=$1`, [p.id]))!.n).toBe(0);
    expect((await one<{ n: number }>(`select count(*)::int n from payouts where partner_id=$1`, [p.id]))!.n).toBe(0);
  });
});
