import './helpers';
import { describe, it, expect, beforeAll } from 'vitest';
import { NextRequest } from 'next/server';
import { makePartner, offer, makeClick, setPosting } from './helpers';
import { q, one } from '../lib/db';
import { recordPayout, setConversionStatusById, upsertNetworkAmount } from '../lib/ledger';
import { GET, POST } from '../app/api/postback/route';

const TOKEN = 'audit-secret-token-123456';
beforeAll(async () => { process.env.POSTBACK_TOKEN = TOKEN; await setPosting('instant'); });

let ipN = 0;
const call = async (qs: Record<string, string>, init: { headers?: Record<string, string>; noToken?: boolean } = {}) => {
  const p = new URLSearchParams(init.noToken ? qs : { token: TOKEN, ...qs });
  const res = await GET(new NextRequest(`http://localhost/api/postback?${p}`, { headers: { 'x-forwarded-for': `10.9.${ipN}.${(ipN++) % 250}`, ...(init.headers ?? {}) } }));
  return { status: res.status, body: await res.json() };
};
const conv = (txid: string) => one(`select * from conversions where dedupe_key=$1`, [`net:${txid}`]);
const ledger = async (txid: string) => q(`select l.kind, l.gross_cents, l.platform_cents, l.net_cents, l.status, l.payout_id from ledger l join conversions c on c.id=l.conversion_id where c.dedupe_key=$1 order by l.created_at, l.kind`, [`net:${txid}`]);
/** Effective gross on the ledger for a conversion = what the partner is credited for (excl. cancelled 'reversed' rows). */
const effGross = async (txid: string) => Number((await one(`select coalesce(sum(l.gross_cents) filter (where l.status <> 'reversed'),0)::int g from ledger l join conversions c on c.id=l.conversion_id where c.dedupe_key=$1`, [`net:${txid}`]))!.g);
const effNet = async (txid: string) => Number((await one(`select coalesce(sum(l.net_cents) filter (where l.status <> 'reversed'),0)::int g from ledger l join conversions c on c.id=l.conversion_id where c.dedupe_key=$1`, [`net:${txid}`]))!.g);

describe('postback auth', () => {
  it('rejects missing / wrong token, accepts query, bearer and x-postback-token', async () => {
    const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
    expect((await call({ click_id: c, txid: 'auth-0', amount: '700' }, { noToken: true })).status).toBe(401);
    expect((await call({ token: 'wrong', click_id: c, txid: 'auth-0', amount: '700' })).status).toBe(401);
    expect((await call({ token: TOKEN.slice(0, -1), click_id: c, txid: 'auth-0', amount: '700' })).status).toBe(401);
    expect(await conv('auth-0')).toBeNull();
    expect((await call({ click_id: c, txid: 'auth-1', amount: '700' }, { noToken: true, headers: { authorization: `Bearer ${TOKEN}` } })).status).toBe(200);
    expect((await call({ click_id: c, txid: 'auth-2', amount: '700' }, { noToken: true, headers: { 'x-postback-token': TOKEN } })).status).toBe(200);
  });
  it('empty POSTBACK_TOKEN env never authorizes an empty token', async () => {
    const saved = process.env.POSTBACK_TOKEN; process.env.POSTBACK_TOKEN = '';
    try { expect((await call({ token: '', txid: 'auth-3', amount: '1' }, { noToken: true })).status).toBe(401); }
    finally { process.env.POSTBACK_TOKEN = saved; }
  });
  it('token is never stored in sync_runs.detail', async () => {
    await call({ txid: 'auth-4', amount: '1' });
    const r = await one(`select detail from sync_runs where kind='postback' and detail->>'txid'='auth-4'`);
    expect(JSON.stringify(r!.detail)).not.toContain(TOKEN);
  });
});

describe('postback amount parsing', () => {
  const cases: [string, number | 'reject'][] = [['700', 70000], ['700.00', 70000], ['1,234.5', 123450], ['$12.34', 1234], ['0.01', 1]];
  for (const [raw, want] of cases) {
    it(`amount="${raw}"`, async () => {
      const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
      const tx = `amt-${raw}`;
      const r = await call({ click_id: c, txid: tx, amount: raw });
      expect(r.status).toBe(200);
      expect(Number((await conv(tx))!.gross_cents)).toBe(want);
    });
  }
  it('"-5" is treated as reversal / nothing to pay', async () => {
    const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
    await call({ click_id: c, txid: 'amt-neg', amount: '-5' });
    expect(await effNet('amt-neg')).toBe(0);
  });
  // An AdsByMoney postback whose amount is garbage / empty / unfilled must NOT book the offer's stored (estimated) payout.
  for (const raw of ['abc', '', '{amount}', '700.005']) {
    it(`garbled amount="${raw}" does not invent revenue`, async () => {
      const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
      const tx = `amt-bad-${raw || 'empty'}`;
      await call({ click_id: c, txid: tx, amount: raw });
      const cv = await conv(tx);
      expect(cv ? Number(cv.gross_cents) : 0).toBe(0);
    });
  }
  it('huge amount fails cleanly (500 + failed sync_run), no partial rows', async () => {
    const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
    const r = await call({ click_id: c, txid: 'amt-huge', amount: '99999999999' });
    expect(r.status).toBe(500);
    expect(await conv('amt-huge')).toBeNull();
  });
});

describe('AdsByMoney overwrite sequence per txid', () => {
  it('700 -> 700 -> 350 -> 0 -> 700 (unpaid)', async () => {
    const p = await makePartner({ cut: 3000 }); const o = await offer(); const c = await makeClick(p.id, o.id);
    const tx = 'seq-unpaid';
    await call({ click_id: c, txid: tx, amount: '700' });
    expect(await effNet(tx)).toBe(49000);
    const dup = await call({ click_id: c, txid: tx, amount: '700' });
    expect(dup.body.action).toBe('unchanged');
    expect(await ledger(tx)).toHaveLength(1);
    await call({ click_id: c, txid: tx, amount: '350' });
    expect(await effNet(tx)).toBe(24500);
    await call({ click_id: c, txid: tx, amount: '0' });
    expect(await effNet(tx)).toBe(0);
    expect((await conv(tx))!.status).toBe('reversed');
    await call({ click_id: c, txid: tx, amount: '0' });
    await call({ click_id: c, txid: tx, amount: '700' });
    expect(await effNet(tx)).toBe(49000);
    expect(await ledger(tx)).toHaveLength(1);
  });

  it('first postback is 0 then 700', async () => {
    const p = await makePartner({ cut: 3000 }); const o = await offer(); const c = await makeClick(p.id, o.id);
    await call({ click_id: c, txid: 'seq-zero-first', amount: '0' });
    expect(await effNet('seq-zero-first')).toBe(0);
    await call({ click_id: c, txid: 'seq-zero-first', amount: '700' });
    expect(await effNet('seq-zero-first')).toBe(49000);
  });

  it('paid 700 -> 350 -> 700: adjustments net exactly', async () => {
    const p = await makePartner({ cut: 3000 }); const o = await offer(); const c = await makeClick(p.id, o.id);
    const tx = 'seq-paid-adj';
    await call({ click_id: c, txid: tx, amount: '700' });
    await setConversionStatusById((await conv(tx))!.id, 'approved');
    expect((await recordPayout(p.id, 'P1'))!.amount).toBe(49000);
    await call({ click_id: c, txid: tx, amount: '350' });
    expect(await effGross(tx)).toBe(35000);
    await call({ click_id: c, txid: tx, amount: '700' });
    expect(await effGross(tx)).toBe(70000);
  });

  it('BUG: paid 700 -> 350 -> 0 over-claws (reversal ignores earlier adjustment)', async () => {
    const p = await makePartner({ cut: 3000 }); const o = await offer(); const c = await makeClick(p.id, o.id);
    const tx = 'seq-paid-adj-rev';
    await call({ click_id: c, txid: tx, amount: '700' });
    await setConversionStatusById((await conv(tx))!.id, 'approved');
    await recordPayout(p.id, 'P1');
    await call({ click_id: c, txid: tx, amount: '350' });
    await call({ click_id: c, txid: tx, amount: '0' });
    expect(await effGross(tx)).toBe(0);   // partner's credited total for a reversed txid must be zero
  });

  it('BUG: paid 700 -> 0 -> 700, then admin "approve all pending" double-credits', async () => {
    const p = await makePartner({ cut: 3000 }); const o = await offer(); const c = await makeClick(p.id, o.id);
    const tx = 'seq-paid-rev-restore';
    await call({ click_id: c, txid: tx, amount: '700' });
    await setConversionStatusById((await conv(tx))!.id, 'approved');
    await recordPayout(p.id, 'P1');
    await call({ click_id: c, txid: tx, amount: '0' });
    await call({ click_id: c, txid: tx, amount: '700' });
    expect(await effGross(tx)).toBe(70000);
    // conversion now reads 'pending' although its commission is paid; admin approves the batch:
    expect((await conv(tx))!.status).toBe('pending');
    await setConversionStatusById((await conv(tx))!.id, 'approved');
    expect(await effGross(tx)).toBe(70000);
  });

  it('BUG: paid -> reversed -> clawback netted in payout -> admin restores: partner never re-credited', async () => {
    const p = await makePartner({ cut: 3000 }); const o = await offer();
    const tx = 'seq-restore-after-netting';
    await call({ click_id: await makeClick(p.id, o.id), txid: tx, amount: '700' });
    await setConversionStatusById((await conv(tx))!.id, 'approved');
    await recordPayout(p.id, 'P1');                                   // +490 paid
    await setConversionStatusById((await conv(tx))!.id, 'reversed');  // -490 clawback
    await call({ click_id: await makeClick(p.id, o.id), txid: tx + '-b', amount: '1000' });
    await setConversionStatusById((await conv(tx + '-b'))!.id, 'approved');
    await recordPayout(p.id, 'P2');                                   // nets the clawback
    await setConversionStatusById((await conv(tx))!.id, 'approved');  // network restores it
    expect(await effGross(tx)).toBe(70000);
  });

  it('BUG: status=paid from a postback marks ledger paid without any payout', async () => {
    const p = await makePartner({ cut: 3000 }); const o = await offer(); const c = await makeClick(p.id, o.id);
    await call({ click_id: c, txid: 'st-paid', amount: '700', status: 'paid' });
    const rows = await ledger('st-paid');
    // a 'paid' ledger row must have a payout_id; otherwise the partner is never paid (owed excludes it)
    expect(rows.filter((r: any) => r.status === 'paid' && !r.payout_id)).toHaveLength(0);
  });

  it('unknown / garbled click_id -> unattributed, flagged, no ledger', async () => {
    for (const cid of ['not-a-uuid', crypto.randomUUID(), '{s1}']) {
      const tx = `unk-${cid}`;
      const r = await call({ click_id: cid, txid: tx, amount: '700' });
      expect(r.status).toBe(200);
      expect((await conv(tx))!.partner_id).toBeNull();
      expect(await ledger(tx)).toHaveLength(0);
    }
  });

  it('same txid, different click_id: first attribution wins, no second row', async () => {
    const a = await makePartner(); const b = await makePartner(); const o = await offer();
    await call({ click_id: await makeClick(a.id, o.id), txid: 'same-tx', amount: '700' });
    await call({ click_id: await makeClick(b.id, o.id), txid: 'same-tx', amount: '700' });
    expect(Number((await one(`select count(*)::int n from ledger where partner_id=$1`, [b.id]))!.n)).toBe(0);
    expect(await ledger('same-tx')).toHaveLength(1);
  });

  it('two identical postbacks at once -> exactly one conversion + one commission', async () => {
    const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
    const rs = await Promise.all([call({ click_id: c, txid: 'race-1', amount: '700' }), call({ click_id: c, txid: 'race-1', amount: '700' })]);
    expect(rs.every((r) => r.status === 200)).toBe(true);
    expect(await ledger('race-1')).toHaveLength(1);
  });

  it('two different first amounts at once -> latest one must win (PGlite serialisation)', async () => {
    const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
    await Promise.all([upsertNetworkAmount({ source: 'postback', txid: 'race-2', clickId: c, amountCents: 70000 }),
      upsertNetworkAmount({ source: 'postback', txid: 'race-2', clickId: c, amountCents: 35000 })]);
    expect(Number((await conv('race-2'))!.gross_cents)).toBe(35000);
  });

  it('POST json and form bodies work the same as GET', async () => {
    const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
    const r1 = await POST(new NextRequest(`http://localhost/api/postback?token=${TOKEN}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ click_id: c, txid: 'post-json', amount: 7 }) }));
    expect(r1.status).toBe(200);
    expect(Number((await conv('post-json'))!.gross_cents)).toBe(700);
  });
});
