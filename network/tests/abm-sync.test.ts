import './helpers';
import { describe, it, expect } from 'vitest';
import { makePartner, offer, makeClick, setPosting } from './helpers';
import { q, one, asPartner } from '../lib/db';
import { upsertNetworkAmount, ingestConversion, recordPayout } from '../lib/ledger';
import { syncAbmDay } from '../lib/abm-sync';
import { partnerOverview } from '../lib/partner-data';
import { totals, rangeFor } from '../lib/admin-data';
import { notifyPostedConversions } from '../lib/notify';

const day = '2026-10-20';
const at = new Date('2026-10-20T19:00:00Z'); // noon in Los Angeles
const dayGross = async () => Number((await one(`select coalesce(sum(gross_cents),0)::int g from conversions
  where not is_demo and status <> 'reversed' and (occurred_at at time zone 'America/Los_Angeles')::date = $1::date`, [day]))!.g);

describe('AdsByMoney daily exact match', () => {
  it('matches the report to the cent by click, by creator, and house; re-sync is a no-op', async () => {
    const before = await dayGross();
    const a = await makePartner({ cut: 3000 });
    const b = await makePartner({ cut: 2500 });
    const o = await offer();
    const ca1 = await makeClick(a.id, o.id), ca2 = await makeClick(a.id, o.id), cb = await makeClick(b.id, o.id);
    // Postbacks we already have: ca1 matches, cb is higher than the report (network lowered it), ca2 missing.
    await upsertNetworkAmount({ source: 'postback', txid: 'd-1', clickId: ca1, amountCents: 70000, occurredAt: at });
    await upsertNetworkAmount({ source: 'postback', txid: 'd-2', clickId: cb, amountCents: 32000, occurredAt: at });
    const rows = [
      { s1: ca1, s2: a.slug, s3: 'main', clicks: 3, earnings: '$700.00' },
      { s1: ca2, s2: a.slug, s3: 'ig', clicks: 2, earnings: '$455.00' },
      { s1: cb, s2: b.slug, s3: 'main', clicks: 4, earnings: '$160.00' },
      { s1: '', s2: b.slug, s3: '', clicks: 1, earnings: '$65.00' },       // S1 dropped, creator known
      { s1: 'NULL', s2: 'NULL', s3: 'NULL', clicks: 9, earnings: '$1,234.56' }, // owner's own traffic
    ];
    const theirs = 70000 + 45500 + 16000 + 6500 + 123456;
    const r = await syncAbmDay(day, rows);
    expect(r.theirs_cents).toBe(theirs);
    expect(r.matched).toBe(true);
    expect(await dayGross()).toBe(before + theirs);
    expect(r.house_cents).toBe(123456);

    // Creator A: 700 + 455 at 30% cut; creator B: 160 (lowered from 320) + 65 partner-level at 25% cut.
    const net = async (pid: string) => Number((await one(`select coalesce(sum(net_cents),0)::int n from ledger where partner_id=$1 and status <> 'reversed'`, [pid]))!.n);
    expect(await net(a.id)).toBe(49000 + 31850);
    expect(await net(b.id)).toBe(12000 + 4875);
    // House revenue has no partner ledger rows.
    expect(Number((await one(`select count(*)::int n from ledger l join conversions c on c.id=l.conversion_id where c.partner_id is null`))!.n)).toBe(0);

    const again = await syncAbmDay(day, rows);
    expect(again.matched).toBe(true);
    expect(again.changes.created ?? 0).toBe(0);
    expect(again.changes.resplit ?? 0).toBe(0);
    expect(await dayGross()).toBe(before + theirs);
    const rec = await one(`select * from reconciliations where source='abm_day' and period_start=$1::date`, [day]);
    expect(rec).toMatchObject({ matched: true, theirs_gross_cents: theirs, ours_gross_cents: theirs });
    expect(Number((await one(`select count(*)::int n from reconciliations where source='abm_day' and period_start=$1::date`, [day]))!.n)).toBe(1);

    // A later report change (late conversion) moves only the difference.
    const later = await syncAbmDay(day, rows.map((x) => (x.s1 === ca2 ? { ...x, earnings: '$910.00' } : x)));
    expect(later.matched).toBe(true);
    expect(await net(a.id)).toBe(49000 + 63700);
  });

  it('after a payout, report changes become adjustment rows instead of rewriting paid history', async () => {
    await setPosting('instant');
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    const c = await makeClick(p.id, o.id);
    const d2 = '2026-10-21';
    await syncAbmDay(d2, [{ s1: c, s2: p.slug, earnings: '100.00' }]);
    await q(`update ledger set status='approved' where partner_id=$1`, [p.id]);
    expect((await recordPayout(p.id, 'test'))?.amount).toBe(7000);
    const r = await syncAbmDay(d2, [{ s1: c, s2: p.slug, earnings: '60.00' }]);
    expect(r.matched).toBe(true);
    const rows = await q(`select kind, net_cents, status from ledger where partner_id=$1 order by created_at`, [p.id]);
    expect(rows.map((x: any) => x.kind)).toEqual(['commission', 'adjustment']);
    expect(rows[1].net_cents).toBe(-2800);
  });
});

describe('next-day revenue posting', () => {
  it('hides today\'s revenue from partner and admin until tomorrow; clicks stay live; notifications wait', async () => {
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    await setPosting('next_day');
    const click = await makeClick(p.id, o.id, 5);
    await ingestConversion({ source: 'postback', clickId: click, externalId: 'nd-today', status: 'approved', grossCents: 70000 });
    const yesterdayClick = await makeClick(p.id, o.id, 3 * 86400);
    await ingestConversion({ source: 'postback', clickId: yesterdayClick, externalId: 'nd-old', status: 'approved', grossCents: 10000, occurredAt: new Date(Date.now() - 2 * 86400_000) });

    const ov = await partnerOverview(p.id);
    expect(ov.earn.lifetime).toBe(7000);   // only the older conversion has posted
    expect(ov.earn.today).toBe(0);
    const raw = await asPartner(p.id, (t) => t.query(`select count(*)::int n from ledger`));
    expect(raw[0].n).toBe(1);               // RLS hides unposted rows entirely
    const clicks = await asPartner(p.id, (t) => t.query(`select count(*)::int n from clicks`));
    expect(clicks[0].n).toBe(2);            // clicks are live
    const adminAll = await totals(rangeFor('all'), false);
    const adminRow = await one(`select coalesce(sum(gross_cents),0)::int g from posted_ledger where partner_id=$1`, [p.id]);
    expect(adminRow!.g).toBe(10000);
    expect(adminAll.cur.gross).toBeGreaterThanOrEqual(10000);
    // No notification for today's conversion yet.
    const notes = async () => Number((await one(`select count(*)::int n from notifications where partner_id=$1`, [p.id]))!.n);
    await notifyPostedConversions();
    expect(await notes()).toBe(1);          // the posted one
    // Next day: move the conversion back a day -> it posts, gets announced once.
    await q(`update ledger set occurred_at = occurred_at - interval '1 day' where partner_id=$1`, [p.id]);
    await notifyPostedConversions();
    await notifyPostedConversions();
    expect(await notes()).toBe(2);
    expect((await partnerOverview(p.id)).earn.lifetime).toBe(56000);
    await setPosting('instant');
  });
});
