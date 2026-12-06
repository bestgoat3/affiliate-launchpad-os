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
