import './helpers';
import { describe, it, expect, beforeAll } from 'vitest';
import { makePartner, offer, makeClick, setPosting } from './helpers';
import { q, one, asPartner } from '../lib/db';
import { upsertNetworkAmount, ingestConversion } from '../lib/ledger';
import { split, reversalOf, resolveCut, parseDollars } from '../lib/money';
import { syncAbmDay } from '../lib/abm-sync';

beforeAll(async () => { await setPosting('instant'); });

describe('money split', () => {
  it('platform + net = gross and reversal cancels exactly, for every cent amount and rate', () => {
    for (const bps of [0, 1, 2500, 3000, 3333, 5000, 9999, 10000]) {
      for (let g = -5000; g <= 5000; g++) {
        const s = split(g, bps);
        expect(s.platform_cents + s.net_cents).toBe(g);
        const r = reversalOf(s);
        expect(s.platform_cents + r.platform_cents).toBe(0);
        expect(s.net_cents + r.net_cents).toBe(0);
        expect(Math.abs(s.platform_cents * 10000 - g * bps)).toBeLessThanOrEqual(5000); // within half a cent
      }
    }
    expect(split(1, 2500)).toMatchObject({ platform_cents: 0, net_cents: 1 });
    expect(split(2, 2500)).toMatchObject({ platform_cents: 1, net_cents: 1 });   // 0.5 rounds up to platform
    expect(split(5, 3000)).toMatchObject({ platform_cents: 2, net_cents: 3 });   // 1.5 -> 2
    expect(split(-5, 3000)).toMatchObject({ platform_cents: -2, net_cents: -3 });
    expect(split(2147483647, 3000).platform_cents + split(2147483647, 3000).net_cents).toBe(2147483647);
  });
  it('resolveCut order: offer override (incl. 0) > partner > default', () => {
    expect(resolveCut({ offerOverrideBps: 0, partnerBps: 3000, defaultBps: 2500 })).toBe(0);
    expect(resolveCut({ offerOverrideBps: null, partnerBps: 2500, defaultBps: 3000 })).toBe(2500);
    expect(resolveCut({ offerOverrideBps: null, partnerBps: null, defaultBps: 2500 })).toBe(2500);
    expect(resolveCut({})).toBe(3000);
  });
  it('parseDollars', () => {
    expect(parseDollars('1,234.5')).toBe(123450);
    expect(parseDollars('-0.05')).toBe(-5);
    expect(() => parseDollars('1.234')).toThrow();
    expect(() => parseDollars('abc')).toThrow();
    expect(() => parseDollars('')).toThrow();
  });
  it('catalog net (SQL round) equals ledger split for odd payouts at 25%/30%', async () => {
    const a = await makePartner({ cut: 3000 }); const b = await makePartner({ cut: 2500 });
    for (const g of [1, 2, 3, 5, 6, 15, 16001, 99999]) {
      const slug = `odd-${g}-${Date.now() % 100000}`;
      await q(`insert into offers(slug,name,vertical,gross_payout_cents,destination_url) values ($1,$1,'x',$2,'https://e.example.com/')`, [slug, g]);
      for (const p of [a, b]) {
        const r = await asPartner(p.id, (t) => t.query(`select net_payout_cents from partner_offer_catalog() where slug=$1`, [slug]));
        expect(r[0].net_payout_cents, `${g}@${p.cut_bps}`).toBe(split(g, p.cut_bps).net_cents);
      }
    }
  });
  it('rate change after a conversion does not rewrite history, even when the amount is re-posted', async () => {
    const p = await makePartner({ cut: 3000 }); const o = await offer(); const c = await makeClick(p.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'rate-1', clickId: c, amountCents: 70000 });
    await q(`update partners set cut_bps=2500 where id=$1`, [p.id]);
    await q(`insert into partner_offer_rates(partner_id, offer_id, cut_bps) values ($1,$2,2000)`, [p.id, o.id]);
    await upsertNetworkAmount({ source: 'postback', txid: 'rate-1', clickId: c, amountCents: 35001 });
    const r = (await one(`select cut_bps, platform_cents, net_cents from ledger where partner_id=$1`, [p.id]))!;
    expect(r).toMatchObject({ cut_bps: 3000, platform_cents: 10500, net_cents: 24501 });
    await upsertNetworkAmount({ source: 'postback', txid: 'rate-2', clickId: await makeClick(p.id, o.id), amountCents: 10000 });
    expect((await one(`select l.cut_bps from ledger l join conversions c on c.id=l.conversion_id where c.dedupe_key='net:rate-2'`))!.cut_bps).toBe(2000);
  });
  it('every ledger row in this DB satisfies platform+net=gross (DB check) and aggregate too', async () => {
    const s = (await one(`select sum(gross_cents)::bigint g, sum(platform_cents)::bigint pl, sum(net_cents)::bigint n, count(*) filter (where platform_cents + net_cents <> gross_cents)::int bad from ledger`))!;
    expect(s.bad).toBe(0);
    expect(Number(s.pl) + Number(s.n)).toBe(Number(s.g));
  });
});

describe('RLS as app_partner', () => {
  it('cannot read anything outside own rows / allowed columns', async () => {
    const a = await makePartner(); const b = await makePartner(); const o = await offer();
    const cb = await makeClick(b.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'rls-b1', clickId: cb, amountCents: 70000, occurredAt: new Date(Date.now() - 3 * 86400_000) });
    await syncAbmDay('2025-05-01', [{ s1: '', s2: b.slug, earnings: '10' }, { s1: '', s2: '', earnings: '5' }]);
    await q(`insert into notifications(partner_id, kind, title) values ($1,'x','for b')`, [b.id]);
    await q(`insert into payouts(partner_id, amount_cents) values ($1, 1)`, [b.id]);
    const bLink = (await q(`insert into links(partner_id, offer_id, code, sub_slug) values ($1,$2,'blnk' || substr(md5(random()::text),1,6),'bx') returning id`, [b.id, o.id]))[0];

    // row-filtered tables: zero rows of b
    for (const [sql, args] of [
      [`select id from ledger where partner_id=$1`, [b.id]], [`select id from clicks where partner_id=$1`, [b.id]],
      [`select id from partners where id=$1`, [b.id]], [`select id from links where partner_id=$1`, [b.id]],
      [`select id from notifications where partner_id=$1`, [b.id]], [`select id from payouts where partner_id=$1`, [b.id]],
      [`select id from page_events where partner_id=$1`, [b.id]],
    ] as [string, unknown[]][]) {
      expect((await asPartner(a.id, (t) => t.query(sql, args))).length, sql).toBe(0);
    }
    // forbidden tables / columns
    for (const sql of [
      `select gross_cents from ledger`, `select platform_cents from ledger`, `select cut_bps from ledger`, `select notified_at from ledger`, `select is_demo from ledger`,
      `select * from posted_ledger`, `select * from conversions`, `select * from fraud_flags`, `select * from sync_runs`, `select * from reconciliations`,
      `select * from settings`, `select * from users`, `select * from sessions`, `select * from applications`, `select * from application_events`, `select * from invites`, `select * from invite_codes`,
      `select * from audit_log`, `select * from emails`, `select * from email_templates`, `select * from partner_offer_rates`, `select * from offers`, // (no `avatars` table on this branch)
      `select cut_bps from partners`, `select email from partners`, `select notes from partners`, `select offer_access from partners`,
      `select ip_hash from clicks`, `select user_agent from clicks`,
    ]) {
      await expect(asPartner(a.id, (t) => t.query(sql)), sql).rejects.toThrow(/permission denied/);
    }
    // writes
    for (const [sql, args] of [
      [`update partners set cut_bps=0 where id=$1`, [a.id]], [`update ledger set net_cents=999999 where partner_id=$1`, [a.id]],
      [`insert into notifications(partner_id, kind, title) values ($1,'x','spoof')`, [b.id]],
      [`update notifications set title='x' where partner_id=$1`, [a.id]],
      [`insert into payouts(partner_id, amount_cents) values ($1, 1)`, [a.id]],
    ] as [string, unknown[]][]) {
      await expect(asPartner(a.id, (t) => t.query(sql, args)), sql).rejects.toThrow(/permission denied|row-level security/);
    }
    // silent no-ops are fine for these (RLS filters target rows)
    await asPartner(a.id, (t) => t.query(`update notifications set read_at=now() where partner_id=$1`, [b.id]));
    expect((await one(`select read_at from notifications where partner_id=$1`, [b.id]))!.read_at).toBeNull();
    await asPartner(a.id, (t) => t.query(`delete from links where id=$1`, [bLink.id]));
    expect(await one(`select id from links where id=$1`, [bLink.id])).not.toBeNull();
    // security-definer functions only expose net / display names
    const lb = await asPartner(a.id, (t) => t.query(`select * from partner_leaderboard()`));
    for (const r of lb) expect(Object.keys(r).sort()).toEqual(['conversions', 'display_name', 'is_me', 'net_cents', 'rank', 'tier']);
  });
  it('a partner can create a link pointing at an offer outside their offer_access, but it never redirects', async () => {
    const a = await makePartner(); const o = await offer();
    await q(`update partners set offer_access='[]'::jsonb where id=$1`, [a.id]);
    await asPartner(a.id, (t) => t.query(`insert into links(partner_id, offer_id, code, sub_slug) values ($1,$2,'zz' || substr(md5(random()::text),1,8),'sneaky')`, [a.id, o.id]));
    const { resolveLink, destinationFor, clearLinkCache } = await import('../lib/tracking');
    clearLinkCache();
    const l = await resolveLink(a.slug, o.slug, 'sneaky');
    expect(l && (await destinationFor(l, crypto.randomUUID()))).toBeFalsy();
  });
});

describe('ingest edge cases', () => {
  it('generic ingest with status=paid never yields a "paid" ledger row without a payout (CSV "Paid" status)', async () => {
    const { importConversionsCsv } = await import('../lib/jobs');
    const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
    await importConversionsCsv(`click_id,transaction id,payout,status\n${c},csv-paid-1,700.00,Paid\n`);
    const rows = await q(`select status, payout_id from ledger where partner_id=$1`, [p.id]);
    expect(rows.filter((r: any) => r.status === 'paid' && !r.payout_id)).toHaveLength(0);
  });
  it('0-amount first postback does not notify the partner "+$0"', async () => {
    const p = await makePartner(); const o = await offer();
    await upsertNetworkAmount({ source: 'postback', txid: 'zero-notify', clickId: await makeClick(p.id, o.id), amountCents: 0 });
    expect(Number((await one(`select count(*)::int n from notifications where partner_id=$1`, [p.id]))!.n)).toBe(0);
  });
  it('ingestConversion is idempotent on click-only dedupe', async () => {
    const p = await makePartner(); const o = await offer(); const c = await makeClick(p.id, o.id);
    await ingestConversion({ source: 'api', clickId: c, status: 'pending', grossCents: 100 });
    await ingestConversion({ source: 'api', clickId: c, status: 'pending', grossCents: 100 });
    expect(Number((await one(`select count(*)::int n from ledger where partner_id=$1`, [p.id]))!.n)).toBe(1);
  });
});
