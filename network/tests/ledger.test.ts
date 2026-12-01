import './helpers';
import { describe, it, expect } from 'vitest';
import { makePartner, offer, makeClick } from './helpers';
import { q, one, asPartner } from '../lib/db';
import { ingestConversion, recordPayout, assignConversion } from '../lib/ledger';

const sumNet = async (pid: string, where = 'true') =>
  Number((await one(`select coalesce(sum(net_cents),0) s from ledger where partner_id=$1 and ${where}`, [pid]))!.s);

describe('conversion ingestion + ledger', () => {
  it('creates a commission at the partner rate and is idempotent', async () => {
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    const click = await makeClick(p.id, o.id);
    const r1 = await ingestConversion({ source: 'postback', clickId: click, externalId: 'tx-1', status: 'pending' });
    const r2 = await ingestConversion({ source: 'postback', clickId: click, externalId: 'tx-1', status: 'pending' });
    expect(r1.created).toBe(true);
    expect(r2.created).toBe(false);
    const rows = await q(`select * from ledger where partner_id=$1`, [p.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ gross_cents: 70000, cut_bps: 3000, platform_cents: 21000, net_cents: 49000, status: 'pending' });
  });

  it('uses 25% partner rate and per-offer override', async () => {
    const p = await makePartner({ cut: 2500 });
    const o = await offer('high-yield-savings');
    const c1 = await makeClick(p.id, o.id);
    await ingestConversion({ source: 'postback', clickId: c1, externalId: 'tx-25', status: 'approved', grossCents: 16000 });
    expect(await sumNet(p.id)).toBe(12000);
    await q(`insert into partner_offer_rates(partner_id, offer_id, cut_bps) values ($1,$2,2000)`, [p.id, o.id]);
    const c2 = await makeClick(p.id, o.id);
    await ingestConversion({ source: 'postback', clickId: c2, externalId: 'tx-20', status: 'approved', grossCents: 16000 });
    const r = await one(`select l.cut_bps, l.net_cents from ledger l join conversions c on c.id=l.conversion_id where c.dedupe_key='net:tx-20'`);
    expect(r).toMatchObject({ cut_bps: 2000, net_cents: 12800 });
  });

  it('rate changes never rewrite history', async () => {
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    await ingestConversion({ source: 'postback', clickId: await makeClick(p.id, o.id), externalId: 'tx-hist', status: 'approved' });
    await q(`update partners set cut_bps=2500 where id=$1`, [p.id]);
    expect(await sumNet(p.id)).toBe(49000);
  });

  it('reversal before payout cancels the commission', async () => {
    const p = await makePartner();
    const o = await offer();
    await ingestConversion({ source: 'postback', clickId: await makeClick(p.id, o.id), externalId: 'tx-rev', status: 'approved' });
    await ingestConversion({ source: 'postback', externalId: 'tx-rev', status: 'reversed' });
    expect(await sumNet(p.id)).toBe(0);
    expect(await sumNet(p.id, `status <> 'reversed'`)).toBe(0);
    expect(await recordPayout(p.id, 'none')).toBeNull();
  });

  it('paid then reversed: clawback nets off the next payout', async () => {
    const p = await makePartner();
    const o = await offer();
    await ingestConversion({ source: 'postback', clickId: await makeClick(p.id, o.id), externalId: 'tx-paid', status: 'approved' });
    const pay1 = await recordPayout(p.id, 'ACH-1');
    expect(pay1?.amount).toBe(49000);
    await ingestConversion({ source: 'postback', externalId: 'tx-paid', status: 'reversed' });
    await ingestConversion({ source: 'postback', clickId: await makeClick(p.id, o.id), externalId: 'tx-next', status: 'approved' });
    const pay2 = await recordPayout(p.id, 'ACH-2');
    expect(pay2).toBeNull(); // clawback (-$490) cancels the new +$490, nothing to pay
    expect(await sumNet(p.id, 'payout_id is null')).toBe(0);
  });

  it('pending -> approved status mirrors onto ledger', async () => {
    const p = await makePartner();
    const o = await offer();
    await ingestConversion({ source: 'postback', clickId: await makeClick(p.id, o.id), externalId: 'tx-pa', status: 'pending' });
    const r = await ingestConversion({ source: 'postback', externalId: 'tx-pa', status: 'approved' });
    expect(r.statusChanged).toBe(true);
    expect((await one(`select status from ledger where partner_id=$1`, [p.id]))!.status).toBe('approved');
  });

  it('unattributed conversions are flagged, then assignable', async () => {
    const p = await makePartner();
    const o = await offer();
    const r = await ingestConversion({ source: 'csv', externalId: 'tx-orphan', status: 'approved', grossCents: 70000 });
    expect(r.unattributed).toBe(true);
    expect(Number((await one(`select count(*) n from fraud_flags where conversion_id=$1 and kind='unattributed'`, [r.conversionId]))!.n)).toBe(1);
    await assignConversion(r.conversionId!, p.id, o.id);
    expect(await sumNet(p.id)).toBe(49000);
  });

  it('flags impossibly fast conversions', async () => {
    const p = await makePartner();
    const o = await offer();
    const c = await makeClick(p.id, o.id, 2);
    await ingestConversion({ source: 'postback', clickId: c, externalId: 'tx-fast', status: 'pending' });
    expect(Number((await one(`select count(*) n from fraud_flags where click_id=$1 and kind='fast_conversion'`, [c]))!.n)).toBe(1);
  });
});

describe('row-level security', () => {
  it('partner A cannot see partner B, gross, or the cut', async () => {
    const a = await makePartner();
    const b = await makePartner();
    const o = await offer();
    await ingestConversion({ source: 'postback', clickId: await makeClick(a.id, o.id), externalId: 'rls-a', status: 'approved' });
    await ingestConversion({ source: 'postback', clickId: await makeClick(b.id, o.id), externalId: 'rls-b', status: 'approved' });
    await asPartner(a.id, async (t) => {
      const led = await t.query(`select partner_id, net_cents from ledger`);
      expect(led.length).toBeGreaterThan(0);
      expect(led.every((r) => r.partner_id === a.id)).toBe(true);
      const clicks = await t.query(`select partner_id from clicks`);
      expect(clicks.every((r) => r.partner_id === a.id)).toBe(true);
      const parts = await t.query(`select id from partners`);
      expect(parts.map((r) => r.id)).toEqual([a.id]);
    });
    for (const sql of [`select gross_cents from ledger`, `select platform_cents from ledger`, `select cut_bps from ledger`,
      `select cut_bps from partners`, `select * from conversions`, `select gross_payout_cents from offers`, `select * from partner_offer_rates`,
      `select * from users`, `select * from applications`, `select ip_hash from clicks`]) {
      await expect(asPartner(a.id, (t) => t.query(sql)), sql).rejects.toThrow(/permission denied/);
    }
  });

  it('offer catalog shows net only, after the partner cut', async () => {
    const a = await makePartner({ cut: 3000 });
    const b = await makePartner({ cut: 2500 });
    const pa = await asPartner(a.id, (t) => t.query(`select * from partner_offer_catalog() where slug='business-registration'`));
    const pb = await asPartner(b.id, (t) => t.query(`select * from partner_offer_catalog() where slug='business-registration'`));
    expect(pa[0].net_payout_cents).toBe(49000);
    expect(pb[0].net_payout_cents).toBe(52500);
    expect(Object.keys(pa[0])).not.toContain('gross_payout_cents');
  });

  it('partners cannot insert links for someone else', async () => {
    const a = await makePartner();
    const b = await makePartner();
    const o = await offer();
    await expect(asPartner(a.id, (t) => t.query(`insert into links(partner_id, offer_id, label, sub_slug, code) values ($1,$2,'x','x','evil1')`, [b.id, o.id])))
      .rejects.toThrow(/row-level security/);
  });
});
