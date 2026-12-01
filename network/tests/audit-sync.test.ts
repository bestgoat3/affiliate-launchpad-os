import './helpers';
import { describe, it, expect, beforeAll } from 'vitest';
import { makePartner, offer, makeClick, setPosting } from './helpers';
import { q, one, asPartner } from '../lib/db';
import { upsertNetworkAmount, recordPayout, setConversionStatusById, assignConversion, owedByPartner } from '../lib/ledger';
import { syncAbmDay } from '../lib/abm-sync';
import { totals, rangeFor } from '../lib/admin-data';
import { partnerOverview } from '../lib/partner-data';

const TZ = 'America/Los_Angeles';
beforeAll(async () => { await setPosting('instant'); });

/** Ledger-based day totals in the report timezone (what admin should show for day D). */
const ledgerDay = async (d: string) => (await one(`select
    coalesce(sum(gross_cents) filter (where status <> 'reversed'),0)::int gross,
    coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::int net,
    coalesce(sum(platform_cents) filter (where status <> 'reversed'),0)::int platform
  from posted_ledger where not is_demo and (occurred_at at time zone $2)::date = $1::date`, [d, TZ]))!;
const houseDay = async (d: string) => Number((await one(`select coalesce(sum(gross_cents),0)::int g from conversions
  where partner_id is null and not is_demo and status <> 'reversed' and (occurred_at at time zone $2)::date = $1::date`, [d, TZ]))!.g);
const netOf = async (pid: string) => Number((await one(`select coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::int n from ledger where partner_id=$1`, [pid]))!.n);
const grossOf = async (pid: string) => Number((await one(`select coalesce(sum(gross_cents) filter (where status <> 'reversed'),0)::int n from ledger where partner_id=$1`, [pid]))!.n);
const pdt = (d: string, hhmm: string) => new Date(`${d}T${hhmm}:00-07:00`);
const setClickTs = (id: string, ts: Date) => q(`update clicks set ts=$2 where id=$1`, [id, ts]);

describe('ABM sync: exact match, re-sync, late postbacks', () => {
  it('sync -> late postback (same day) -> re-sync stays exact, no double count', async () => {
    const D = '2025-06-10';
    const a = await makePartner({ cut: 3000 }); const o = await offer();
    const c1 = await makeClick(a.id, o.id), c2 = await makeClick(a.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'L-1', clickId: c1, amountCents: 70000, occurredAt: pdt(D, '12:00') });
    const rows = [{ s1: c1, s2: a.slug, earnings: '700.00' }, { s1: c2, s2: a.slug, earnings: '100.01' }];
    const r1 = await syncAbmDay(D, rows);
    expect(r1.matched).toBe(true);
    expect(await grossOf(a.id)).toBe(80001);
    // c2's postback finally arrives, dated the same day.
    await upsertNetworkAmount({ source: 'postback', txid: 'L-2', clickId: c2, amountCents: 10001, occurredAt: pdt(D, '13:00') });
    expect(await grossOf(a.id)).toBe(90002);            // temporarily double-counted until the next sync (by design)
    const r2 = await syncAbmDay(D, rows);
    expect(r2.matched).toBe(true);
    expect(await grossOf(a.id)).toBe(80001);
    const r3 = await syncAbmDay(D, rows);
    expect(r3.changes.created ?? 0).toBe(0); expect(r3.changes.resplit ?? 0).toBe(0);
    expect(await grossOf(a.id)).toBe(80001);
    const ld = await ledgerDay(D);
    expect(ld.gross).toBe(80001);
    expect(ld.net + ld.platform).toBe(ld.gross);
  });

  it('S2-only rows, house rows, unknown-UUID rows, negative adjustments', async () => {
    const D = '2025-06-11';
    const a = await makePartner({ cut: 3000 }); const b = await makePartner({ cut: 2500 }); const o = await offer();
    // We hold more than ABM for b at partner level (manual partner conversion with no click).
    const cb = await makeClick(b.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'S-b', clickId: cb, amountCents: 50000, occurredAt: pdt(D, '09:00') });
    const rows = [
      { s1: '', s2: a.slug, earnings: '65.03' },
      { s1: crypto.randomUUID(), s2: a.slug, earnings: '10.00' },   // S1 not ours -> S2
      { s1: cb, s2: b.slug, earnings: '300.00' },                    // ABM lowered b's click -> negative adjustment
      { s1: 'NULL', s2: 'NULL', earnings: '1,234.56' },
      { s1: '', s2: 'not-a-partner', earnings: '1.11' },             // unknown S2 -> house
      { s1: '', s2: '', earnings: '-2.00' },                         // ABM negative row
    ];
    const theirs = 6503 + 1000 + 30000 + 123456 + 111 - 200;
    const r = await syncAbmDay(D, rows);
    expect(r.theirs_cents).toBe(theirs);
    expect(r.matched).toBe(true);
    expect(r.house_cents).toBe(123456 + 111 - 200);
    expect(await grossOf(a.id)).toBe(7503);
    expect(await grossOf(b.id)).toBe(30000);
    expect(await netOf(b.id)).toBe(22500);
    const ld = await ledgerDay(D);
    expect(ld.gross + (await houseDay(D))).toBe(theirs);
    // Re-sync idempotent
    const r2 = await syncAbmDay(D, rows);
    expect(Object.keys(r2.changes).filter((k) => k !== 'unchanged' && k !== 'none')).toEqual([]);
  });

  it('admin day view (custom range) equals ABM gross for that day incl. evening PT conversions', async () => {
    const D = '2025-06-12';
    const a = await makePartner({ cut: 3000 }); const o = await offer();
    const c1 = await makeClick(a.id, o.id), c2 = await makeClick(a.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'T-1', clickId: c1, amountCents: 70000, occurredAt: pdt(D, '12:00') });
    await upsertNetworkAmount({ source: 'postback', txid: 'T-2', clickId: c2, amountCents: 45555, occurredAt: pdt(D, '20:30') }); // = D+1 03:30 UTC
    const rows = [{ s1: c1, s2: a.slug, earnings: '700' }, { s1: c2, s2: a.slug, earnings: '455.55' }, { s1: '', s2: '', earnings: '12.34' }];
    const r = await syncAbmDay(D, rows);
    expect(r.matched).toBe(true);
    // Ledger + house in the report timezone equals ABM:
    expect((await ledgerDay(D)).gross + (await houseDay(D))).toBe(r.theirs_cents);
    // What the admin dashboard shows for "custom D..D":
    const t = await totals(rangeFor('custom', D, D), false);
    expect(t.cur.gross).toBe(r.theirs_cents);
    expect(t.cur.partner_net + t.cur.profit).toBe(t.cur.gross);
  });

  it('paid then corrected by postback: day D ledger still equals ABM day D', async () => {
    const D = '2025-06-13';
    const a = await makePartner({ cut: 3000 }); const o = await offer();
    const c1 = await makeClick(a.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'PC-1', clickId: c1, amountCents: 70000, occurredAt: pdt(D, '12:00') });
    expect((await syncAbmDay(D, [{ s1: c1, s2: a.slug, earnings: '700' }])).matched).toBe(true);
    await setConversionStatusById((await one(`select id from conversions where dedupe_key='net:PC-1'`))!.id, 'approved');
    expect((await recordPayout(a.id, 'P'))!.amount).toBe(49000);
    // ABM lowers it to 600 via postback, then the report for D says 600.
    await upsertNetworkAmount({ source: 'postback', txid: 'PC-1', clickId: c1, amountCents: 60000 });
    const r = await syncAbmDay(D, [{ s1: c1, s2: a.slug, earnings: '600' }]);
    expect(r.matched).toBe(true);
    expect(await grossOf(a.id)).toBe(60000);           // all-time is right
    expect((await ledgerDay(D)).gross).toBe(60000);     // but is day D right?
  });

  it('paid then corrected by report only (no postback): adjustment row, exact', async () => {
    const D = '2025-06-14';
    const a = await makePartner({ cut: 3000 }); const o = await offer();
    const c1 = await makeClick(a.id, o.id);
    await syncAbmDay(D, [{ s1: c1, s2: a.slug, earnings: '100.01' }]);
    await q(`update ledger set status='approved' where partner_id=$1`, [a.id]);
    await recordPayout(a.id, 'P');
    const r = await syncAbmDay(D, [{ s1: c1, s2: a.slug, earnings: '33.33' }]);
    expect(r.matched).toBe(true);
    expect(await grossOf(a.id)).toBe(3333);
    expect((await ledgerDay(D)).gross).toBe(3333);
    const again = await syncAbmDay(D, [{ s1: c1, s2: a.slug, earnings: '33.33' }]);
    expect(again.changes.adjusted ?? 0).toBe(0);
    expect(await grossOf(a.id)).toBe(3333);
  });

  it('S1 dropped by ABM for a postback we hold: partner net should not change (cut must follow the offer override)', async () => {
    const D = '2025-06-15';
    const a = await makePartner({ cut: 3000 }); const o = await offer();
    await q(`insert into partner_offer_rates(partner_id, offer_id, cut_bps) values ($1,$2,2000)`, [a.id, o.id]);
    const c1 = await makeClick(a.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'DROP-1', clickId: c1, amountCents: 70000, occurredAt: pdt(D, '12:00') });
    const before = await netOf(a.id);
    expect(before).toBe(56000);
    const r = await syncAbmDay(D, [{ s1: '', s2: a.slug, earnings: '700' }]);
    expect(r.matched).toBe(true);
    expect(await grossOf(a.id)).toBe(70000);
    expect(await netOf(a.id)).toBe(before);
  });

  it('click insert failed -> postback unattributed -> sync credits via S2 -> admin assigns -> no double credit', async () => {
    const D = '2025-06-16';
    const a = await makePartner({ cut: 3000 }); const o = await offer();
    const lost = crypto.randomUUID(); // click row never written
    await upsertNetworkAmount({ source: 'postback', txid: 'LOST-1', clickId: lost, amountCents: 70000, occurredAt: pdt(D, '12:00') });
    const rows = [{ s1: lost, s2: a.slug, earnings: '700' }];
    expect((await syncAbmDay(D, rows)).matched).toBe(true);
    expect(await grossOf(a.id)).toBe(70000);
    // admin still sees an open "unattributed" flag and assigns it:
    const cv = (await one(`select id from conversions where dedupe_key='net:LOST-1'`))!;
    expect(Number((await one(`select count(*)::int n from fraud_flags where conversion_id=$1 and status='open'`, [cv.id]))!.n)).toBe(1);
    await assignConversion(cv.id, a.id, o.id);
    expect(await grossOf(a.id)).toBe(70000); // double credited until next re-sync?
  });
});

describe('aggregates', () => {
  it('admin owed == partner "Approved" card when a clawback is outstanding', async () => {
    const a = await makePartner({ cut: 3000 }); const o = await offer();
    await upsertNetworkAmount({ source: 'postback', txid: 'AG-1', clickId: await makeClick(a.id, o.id), amountCents: 70000, occurredAt: new Date(Date.now() - 3 * 86400_000) });
    await setConversionStatusById((await one(`select id from conversions where dedupe_key='net:AG-1'`))!.id, 'approved');
    await recordPayout(a.id, 'P');
    await upsertNetworkAmount({ source: 'postback', txid: 'AG-1', amountCents: 0 });            // clawback -490
    await upsertNetworkAmount({ source: 'postback', txid: 'AG-2', clickId: await makeClick(a.id, o.id), amountCents: 100000, occurredAt: new Date(Date.now() - 3 * 86400_000) });
    await setConversionStatusById((await one(`select id from conversions where dedupe_key='net:AG-2'`))!.id, 'approved');
    await q(`update ledger set occurred_at = occurred_at - interval '2 days' where partner_id=$1`, [a.id]);
    const owed = (await owedByPartner()).find((r) => r.partner_id === a.id)!.owed;
    const ov = await partnerOverview(a.id);
    expect(owed).toBe(70000 - 49000);
    expect(ov.earn.lifetime).toBe(await asPartner(a.id, async (t) => Number((await t.query(`select coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::int n from ledger`))[0].n)));
    expect(ov.earn.approved).toBe(owed); // card says "Paid on the next payout"
  });
});

describe('next-day posting', () => {
  it('posted_cutoff() = local midnight in America/Los_Angeles across DST', async () => {
    const src = (await one<{ prosrc: string }>(`select prosrc from pg_proc where proname='posted_cutoff'`))!.prosrc;
    await q(`insert into settings(key,value) values ('revenue_posting','"next_day"') on conflict (key) do update set value=excluded.value`);
    try {
      const at = async (iso: string) => new Date((await one(`select (${src.replace(/now\(\)/g, `'${iso}'::timestamptz`)}) v`))!.v).toISOString();
      expect(await at('2026-03-08T07:59:00Z')).toBe('2026-03-07T08:00:00.000Z'); // Mar 7 23:59 PST
      expect(await at('2026-03-08T08:00:00Z')).toBe('2026-03-08T08:00:00.000Z'); // midnight PST, DST starts at 2am
      expect(await at('2026-03-09T06:59:00Z')).toBe('2026-03-08T08:00:00.000Z'); // Mar 8 23:59 PDT
      expect(await at('2026-03-09T07:00:00Z')).toBe('2026-03-09T07:00:00.000Z');
      expect(await at('2026-11-01T06:59:00Z')).toBe('2026-10-31T07:00:00.000Z');
      expect(await at('2026-11-01T07:00:00Z')).toBe('2026-11-01T07:00:00.000Z');
      expect(await at('2026-11-02T07:59:00Z')).toBe('2026-11-01T07:00:00.000Z'); // Nov 1 23:59 PST (25h day)
      expect(await at('2026-11-02T08:00:00Z')).toBe('2026-11-02T08:00:00.000Z');
    } finally { await setPosting('instant'); }
  });

  it('nothing from today leaks to the partner (ledger, leaderboard, breakdown, notifications, partner row)', async () => {
    await setPosting('next_day');
    try {
      const a = await makePartner({ cut: 3000 }); const o = await offer();
      await q(`update partners set leaderboard_opt_in=true where id=$1`, [a.id]);
      const c = await makeClick(a.id, o.id, 60);
      await upsertNetworkAmount({ source: 'postback', txid: 'ND-1', clickId: c, amountCents: 70000 });
      const ov = await partnerOverview(a.id);
      expect(ov.earn.lifetime).toBe(0); expect(ov.earn.pending).toBe(0);
      expect(ov.monthConv.n).toBe(0); expect(ov.traffic.conversions).toBe(0);
      expect(ov.leaderboard.find((r: any) => r.is_me)?.net_cents ?? 0).toBe(0);
      expect(ov.notifications).toHaveLength(0);
      expect(ov.daily.reduce((s: number, d: any) => s + d.value, 0)).toBe(0);
      const other = await makePartner();
      const lb = await asPartner(other.id, (t) => t.query(`select * from partner_leaderboard()`));
      expect(lb.find((r: any) => r.display_name === a.display_name)?.net_cents ?? 0).toBe(0);
      // first_conversion_at is a granted partner column: does it reveal today's unposted conversion?
      expect(ov.me.first_conversion_at).toBeNull();
      const adm = await totals(rangeFor('all'), false);
      const adm2 = (await owedByPartner()).find((r) => r.partner_id === a.id)!;
      expect(adm2.pending).toBe(0);
      expect(adm.cur).toBeTruthy();
    } finally { await setPosting('instant'); }
  });
});
