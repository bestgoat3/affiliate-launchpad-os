import './helpers';
import { describe, it, expect } from 'vitest';
import { makePartner, offer, makeClick } from './helpers';
import { q, one } from '../lib/db';
import { upsertNetworkAmount, recordPayout } from '../lib/ledger';
import { importConversionsCsv } from '../lib/jobs';
import { getSetting } from '../lib/settings';
import { buildDestination } from '../lib/tracking';

const ledgerFor = (pid: string) => q(`select kind, gross_cents, net_cents, platform_cents, status from ledger where partner_id=$1 order by created_at`, [pid]);

describe('AdsByMoney integration', () => {
  it('uses the confirmed s1/s2/s3 sub-ID template', async () => {
    expect(await getSetting('subid_template')).toBe('s1={click_id}&s2={partner_slug}&s3={sub_slug}');
    const d = buildDestination('https://secure.example.com/pr/abc123', await getSetting('subid_template'), { click_id: 'c1', partner_slug: 'maya', sub_slug: 'ig-story' })!;
    expect(d).toBe('https://secure.example.com/pr/abc123?s1=c1&s2=maya&s3=ig-story');
  });

  it('repeated postbacks for one transaction: idempotent, overwrite amount, reversal on 0', async () => {
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    const click = await makeClick(p.id, o.id);
    const a = await upsertNetworkAmount({ source: 'postback', txid: 'abm-1', clickId: click, amountCents: 70000 });
    expect(a.action).toBe('created');
    expect((await ledgerFor(p.id))[0]).toMatchObject({ kind: 'commission', gross_cents: 70000, net_cents: 49000, status: 'pending' });
    expect((await upsertNetworkAmount({ source: 'postback', txid: 'abm-1', clickId: click, amountCents: 70000 })).action).toBe('unchanged');
    expect((await upsertNetworkAmount({ source: 'postback', txid: 'abm-1', clickId: click, amountCents: 90000 })).action).toBe('resplit');
    expect((await ledgerFor(p.id))[0]).toMatchObject({ gross_cents: 90000, net_cents: 63000, platform_cents: 27000 });
    expect((await upsertNetworkAmount({ source: 'postback', txid: 'abm-1', clickId: click, amountCents: 0 })).action).toBe('reversed');
    const sum = (await ledgerFor(p.id)).reduce((s, r) => s + r.net_cents, 0);
    expect(sum).toBe(0);
    expect((await one(`select count(*)::int n from conversions where dedupe_key='net:abm-1'`))!.n).toBe(1);
  });

  it('amount change after payout books an adjustment for the delta', async () => {
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    const click = await makeClick(p.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'abm-paid', clickId: click, amountCents: 10000 });
    await q(`update ledger set status='approved' where partner_id=$1`, [p.id]);
    expect((await recordPayout(p.id, 'ACH'))!.amount).toBe(7000);
    expect((await upsertNetworkAmount({ source: 'postback', txid: 'abm-paid', clickId: click, amountCents: 15000 })).action).toBe('adjusted');
    const adj = (await ledgerFor(p.id)).find((r) => r.kind === 'adjustment')!;
    expect(adj).toMatchObject({ gross_cents: 5000, net_cents: 3500, status: 'approved' });
    expect((await recordPayout(p.id, 'ACH-2'))!.amount).toBe(3500);
  });

  it('imports the AdsByMoney S1/S2/S3 report and matches the day to the cent', async () => {
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    const c1 = await makeClick(p.id, o.id);
    const c2 = await makeClick(p.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'abm-csv-1', clickId: c1, amountCents: 70000, occurredAt: new Date('2026-11-15T20:00:00Z') });
    const csv = [
      'Date,Campaign,Content Unit,S1,S2,S3,Clicks,RPC,Earnings',
      `2026-11-15,Business Registration Services,Main,${c1},${p.slug},main,1,$700.00,"$700.00"`,
      `2026-11-15,Business Registration Services,Main,${c2},${p.slug},ig-story,1,$700.00,"$700.00"`,
      '2026-11-15,High-Yield Savings Accounts,Main,,,,3,$10.00,$30.00',
    ].join('\n');
    const r = await importConversionsCsv(csv);
    expect(r.mode).toBe('adsbymoney');
    expect(r.days).toEqual([{ date: '2026-11-15', ours: 143000, theirs: 143000, matched: true }]);
    expect(r.created).toBe(2); // c2 click adjustment + house revenue; c1 already matched by its postback
    expect(r.unattributedCents).toBe(3000);
    const again = await importConversionsCsv(csv);
    expect(again.created).toBe(0);
    expect(again.matched).toBe(1);
    const net = (await ledgerFor(p.id)).reduce((s, x) => s + x.net_cents, 0);
    expect(net).toBe(98000);
  });

  it('postback route: token required, macros mapped, bearer header accepted', async () => {
    process.env.POSTBACK_TOKEN = 'test-secret';
    const { GET, POST } = await import('../app/api/postback/route');
    const { NextRequest } = await import('next/server');
    const p = await makePartner();
    const o = await offer();
    const click = await makeClick(p.id, o.id);
    const bad = await GET(new NextRequest(`http://x/api/postback?token=nope&click_id=${click}&txid=r1&amount=700`));
    expect(bad.status).toBe(401);
    const ok = await GET(new NextRequest(`http://x/api/postback?token=test-secret&click_id=${click}&partner={s2}&txid=r1&amount=700.00&event_time=1763200000`));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, action: 'created' });
    const viaHeader = await POST(new NextRequest(`http://x/api/postback`, { method: 'POST', headers: { authorization: 'Bearer test-secret', 'content-type': 'application/json' }, body: JSON.stringify({ click_id: click, txid: 'r1', amount: '700.00' }) }));
    expect(await viaHeader.json()).toMatchObject({ ok: true, action: 'unchanged' });
    const conv = (await one(`select occurred_at, gross_cents from conversions where dedupe_key='net:r1'`))!;
    expect(conv.gross_cents).toBe(70000);
    expect(new Date(conv.occurred_at).getTime()).toBe(1763200000 * 1000);
  });
});
