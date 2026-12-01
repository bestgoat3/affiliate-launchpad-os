import './helpers';
import { describe, it, expect } from 'vitest';
import { makePartner, offer, makeClick } from './helpers';
import { q, one } from '../lib/db';
import { upsertNetworkAmount } from '../lib/ledger';
import { syncAbmDay, approvePendingBefore } from '../lib/abm-sync';

const status = async (key: string) => (await one<{ status: string }>(`select status from conversions where dedupe_key=$1`, [key]))!.status;
const ledgerStatuses = async (pid: string) => (await q<{ status: string }>(`select distinct status from ledger where partner_id=$1`, [pid])).map((r) => r.status).sort();

describe('AdsByMoney day sync auto-approval', () => {
  it('approves a matched day\'s pending conversions and ledger rows, keeping their dates (Net-30 unchanged)', async () => {
    const day = '2026-09-14';
    const at = new Date('2026-09-14T19:00:00Z'); // noon in Los Angeles
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    const c1 = await makeClick(p.id, o.id), c2 = await makeClick(p.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'aa-1', clickId: c1, amountCents: 40000, occurredAt: at });
    expect(await status('net:aa-1')).toBe('pending');
    const occurredBefore = (await one(`select occurred_at from conversions where dedupe_key='net:aa-1'`))!.occurred_at;

    const r = await syncAbmDay(day, [
      { s1: c1, s2: p.slug, earnings: '$400.00' },
      { s1: c2, s2: p.slug, earnings: '$100.00' }, // no postback: created by the sync as an adjustment
    ]);
    expect(r.matched).toBe(true);
    expect(r.approved).toBeGreaterThanOrEqual(2);
    expect(await status('net:aa-1')).toBe('approved');
    expect(await status(`net:abm-day:${day}:c:${c2}`)).toBe('approved');
    expect(await ledgerStatuses(p.id)).toEqual(['approved']);
    // Approval never moves the conversion's date, so the payout month (paid on the 30th of the next month) is unchanged.
    expect(new Date((await one(`select occurred_at from conversions where dedupe_key='net:aa-1'`))!.occurred_at).getTime()).toBe(new Date(occurredBefore).getTime());
    const run = await one(`select status, detail from sync_runs where kind='abm_day_sync' order by started_at desc limit 1`);
    expect(run!.status).toBe('ok');
  });

  it('leaves a day with a gap pending', async () => {
    const day = '2026-09-15';
    const at = new Date('2026-09-15T19:00:00Z');
    const p = await makePartner();
    const o = await offer();
    const c1 = await makeClick(p.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'aa-2', clickId: c1, amountCents: 30000, occurredAt: at });
    const r = await syncAbmDay(day, [{ s1: c1, s2: p.slug, earnings: 'not money' }]);
    expect(r.matched).toBe(false);
    expect(r.approved).toBeUndefined();
    expect(await status('net:aa-2')).toBe('pending');
  });

  it('keeps a conversion with an open quality flag pending on a matched day', async () => {
    const day = '2026-09-17';
    const p = await makePartner();
    const o = await offer();
    const c1 = await makeClick(p.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'aa-5', clickId: c1, amountCents: 2000, occurredAt: new Date('2026-09-17T19:00:00Z') });
    const conv = (await one<{ id: string }>(`select id from conversions where dedupe_key='net:aa-5'`))!;
    await q(`insert into fraud_flags(kind, partner_id, click_id, conversion_id, detail) values ('bot_conversion',$1,$2,$3,'test')`, [p.id, c1, conv.id]);
    const r = await syncAbmDay(day, [{ s1: c1, s2: p.slug, earnings: '$20.00' }]);
    expect(r.matched).toBe(true);
    expect(await status('net:aa-5')).toBe('pending');
    // Once the owner clears the flag, the next sync approves it.
    await q(`update fraud_flags set status='cleared' where conversion_id=$1`, [conv.id]);
    await syncAbmDay('2026-09-18', []);
    expect(await status('net:aa-5')).toBe('approved');
  });

  it('approvePendingBefore approves only pending conversions before the date', async () => {
    const p = await makePartner();
    const o = await offer();
    const c1 = await makeClick(p.id, o.id), c2 = await makeClick(p.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'aa-3', clickId: c1, amountCents: 1000, occurredAt: new Date('2026-08-02T19:00:00Z') });
    await upsertNetworkAmount({ source: 'postback', txid: 'aa-4', clickId: c2, amountCents: 1000, occurredAt: new Date('2026-08-20T19:00:00Z') });
    expect(await approvePendingBefore('2026-08-10')).toBeGreaterThanOrEqual(1);
    expect(await status('net:aa-3')).toBe('approved');
    expect(await status('net:aa-4')).toBe('pending');
  });

  it('marks the run failed when the sync throws', async () => {
    const { vi } = await import('vitest');
    const ledger = await import('../lib/ledger');
    const p = await makePartner();
    const spy = vi.spyOn(ledger, 'setNetworkAdjustment').mockRejectedValueOnce(new Error('boom'));
    try {
      await expect(syncAbmDay('2026-09-16', [{ s1: '', s2: p.slug, earnings: '$5.00' }])).rejects.toThrow('boom');
    } finally { spy.mockRestore(); }
    const run = await one(`select status, detail from sync_runs where kind='abm_day_sync' order by started_at desc limit 1`);
    expect(run!.status).toBe('failed');
    expect(run!.detail).toMatchObject({ date: '2026-09-16', error: 'boom' });
  });
});
