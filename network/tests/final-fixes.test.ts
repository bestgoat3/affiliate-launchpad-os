import './helpers';
import { describe, it, expect } from 'vitest';
import { makePartner, offer, makeClick } from './helpers';
import { q, one } from '../lib/db';
import { upsertNetworkAmount } from '../lib/ledger';
import { syncAbmDay } from '../lib/abm-sync';
import { partnerOverview } from '../lib/partner-data';
import { leaderboard, rangeFor } from '../lib/admin-data';
import { notifyPostedConversions } from '../lib/notify';
import { importConversionsCsv } from '../lib/jobs';
import { recordVideo, RULES_VIDEO, rulesWatched } from '../lib/welcome';
import { safeNextPath } from '../lib/safe-next';
import robots from '../app/robots';

describe('AdsByMoney day-sync corrections', () => {
  it('move money but are never counted as extra conversions or announced', async () => {
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    const c = await makeClick(p.id, o.id);
    const day = '2026-10-25';
    await upsertNetworkAmount({ source: 'postback', txid: 'fx-adj-1', clickId: c, amountCents: 5000, occurredAt: new Date('2026-10-25T19:00:00Z') });
    await notifyPostedConversions();
    const notes = async () => Number((await one(`select count(*)::int n from notifications where partner_id=$1`, [p.id]))!.n);
    const announced = await notes();

    // The report says $80 for this click: a +$30 correction row is booked.
    const r = await syncAbmDay(day, [{ s1: c, s2: p.slug, earnings: '80.00' }]);
    expect(r.matched).toBe(true);
    const rows = await q(`select sync_adj, net_cents from ledger where partner_id=$1 and kind='commission' order by created_at`, [p.id]);
    expect(rows.map((x: any) => x.sync_adj)).toEqual([false, true]);
    expect(rows.reduce((s: number, x: any) => s + Number(x.net_cents), 0)).toBe(5600); // money still matches the report

    // One sale = one conversion everywhere.
    expect((await partnerOverview(p.id)).traffic.conversions).toBe(1);
    const lb = (await leaderboard(rangeFor('all'), false)).find((x: any) => x.id === p.id);
    expect(lb?.conversions).toBe(1);
    expect(lb?.net).toBe(5600);

    // The positive correction never triggers a second "new conversion" notice.
    await notifyPostedConversions();
    await notifyPostedConversions();
    expect(await notes()).toBe(announced);
  });
});

describe('generic CSV import', () => {
  it('does not book a sale twice when the CSV has no transaction id and the postback already created it', async () => {
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    const c = await makeClick(p.id, o.id);
    await upsertNetworkAmount({ source: 'postback', txid: 'fx-csv-1', clickId: c, amountCents: 5000 });
    const r = await importConversionsCsv(`SubID,Payout,Status\n${c},50,approved\n`);
    expect(r.created).toBe(0);
    const convs = await q(`select dedupe_key, status from conversions where click_id=$1`, [c]);
    expect(convs).toHaveLength(1);
    expect(convs[0].status).toBe('approved'); // the CSV status still applies to the existing sale
    expect(Number((await one(`select coalesce(sum(net_cents),0)::int n from ledger where partner_id=$1 and status <> 'reversed'`, [p.id]))!.n)).toBe(3500);
  });

  it('books a date-only row on that day in the report timezone (not the previous evening)', async () => {
    const p = await makePartner({ cut: 3000 });
    const o = await offer();
    const c = await makeClick(p.id, o.id);
    const r = await importConversionsCsv(`SubID,Payout,Status,Date\n${c},20,approved,2026-11-30\n`);
    expect(r.created).toBe(1);
    const d = await one<{ d: string }>(`select to_char((occurred_at at time zone 'America/Los_Angeles')::date, 'YYYY-MM-DD') d from conversions where click_id=$1`, [c]);
    expect(d!.d).toBe('2026-11-30');
  });
});

describe('rules video gate', () => {
  it('only counts the rules video as watched after real (server-timed) viewing', async () => {
    const p = await makePartner({ status: 'onboarding' });
    const t0 = Date.parse('2026-12-01T10:00:00Z');
    await recordVideo(p.id, RULES_VIDEO, 25, t0);
    await recordVideo(p.id, RULES_VIDEO, 100, t0 + 2000); // skipped to the end
    const ob = async () => (await one(`select onboarding from partners where id=$1`, [p.id]))!.onboarding;
    expect(rulesWatched(await ob())).toBe(false);
    // A real play: 25% then 90% about 20 seconds later.
    await recordVideo(p.id, RULES_VIDEO, 25, t0 + 60_000);
    await recordVideo(p.id, RULES_VIDEO, 90, t0 + 80_000);
    expect(rulesWatched(await ob())).toBe(true);
  });
});

describe('login next', () => {
  it('only allows same-origin paths', () => {
    expect(safeNextPath('/app/links?x=1')).toBe('/app/links?x=1');
    expect(safeNextPath('/\\evil.example')).toBeNull();
    expect(safeNextPath('//evil.example')).toBeNull();
    expect(safeNextPath('https://evil.example')).toBeNull();
    expect(safeNextPath('/\tevil')).toBeNull();
    expect(safeNextPath('')).toBeNull();
  });
});

describe('robots.txt', () => {
  it('keeps /apply crawlable while blocking the private app', () => {
    const rule: any = (robots() as any).rules[0];
    const rx = (r: string) => new RegExp('^' + r.replace(/[.*+?^{}()|[\]\\]/g, '\\$&').replace(/\\\$$/, '$').replace(/\$$/, '$'));
    const blocked = (path: string) => (rule.disallow as string[]).some((r) => rx(r).test(path));
    expect(blocked('/apply')).toBe(false);
    expect(blocked('/apply/book')).toBe(false);
    expect(blocked('/app')).toBe(true);
    expect(blocked('/app/links')).toBe(true);
    expect(blocked('/app?welcome=1')).toBe(true);
    expect(blocked('/admin')).toBe(true);
    expect(blocked('/admin/settings')).toBe(true);
  });
});
