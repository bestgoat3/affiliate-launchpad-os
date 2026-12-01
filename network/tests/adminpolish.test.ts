import './helpers';
import { describe, it, expect, beforeAll } from 'vitest';
import { NextRequest } from 'next/server';
import { q, one } from '../lib/db';
import { cleanupTestPostbacks, dismissFailedRun } from '../lib/adminpolish-jobs';
import { comparisonStatus } from '../lib/comparison';
import { nextPayoutDate } from '../lib/backup';
import { GET } from '../app/api/postback/route';

const TOKEN = 'adminpolish-token-1234567';
beforeAll(() => { process.env.POSTBACK_TOKEN = TOKEN; });

const failed = async (detail: Record<string, unknown>, kind = 'postback') =>
  (await q(`insert into sync_runs(kind, status, detail, finished_at) values ($1,'failed',$2, now()) returning id`, [kind, JSON.stringify(detail)]))[0].id as string;
const failedCount = async () => Number((await one(`select count(*)::int n from sync_runs where status='failed' and started_at > now() - interval '7 days'`))!.n);

describe('failed test-postback cleanup', () => {
  it('deletes the old "Test postback" ping and other unfilled-placeholder postbacks, keeps real failures', async () => {
    const ping = await failed({ txid: 'selftest-noop', error: 'bad or missing amount', amount: '{amount}', click_id: '{s1}' });
    const macroOnly = await failed({ txid: 'abc-1', amount: '{amount}', error: 'bad or missing amount' });
    const real = await failed({ txid: 'real-1', amount: 'abc', error: 'bad or missing amount' });
    const otherKind = await failed({ txid: 'selftest-x' }, 'csv_import');
    const removed = await cleanupTestPostbacks();
    expect(removed).toBeGreaterThanOrEqual(2);
    const left = (await q(`select id from sync_runs where id = any($1::uuid[])`, [[ping, macroOnly, real, otherKind]])).map((r: any) => r.id);
    expect(left.sort()).toEqual([real, otherKind].sort());
    expect(await cleanupTestPostbacks()).toBe(0); // idempotent
  });

  it('a new selftest ping records nothing', async () => {
    const before = Number((await one(`select count(*)::int n from sync_runs where kind='postback'`))!.n);
    const p = new URLSearchParams({ token: TOKEN, txid: 'selftest-noop', amount: '12', click_id: 'abc' });
    const res = await GET(new NextRequest(`http://localhost/api/postback?${p}`, { headers: { 'x-forwarded-for': '10.77.0.1' } }));
    expect(res.status).toBe(200);
    expect((await res.json()).test).toBe(true);
    expect(Number((await one(`select count(*)::int n from sync_runs where kind='postback'`))!.n)).toBe(before);
  });
});

describe('dismiss failed job', () => {
  it('stops counting as failed and only touches failed runs', async () => {
    const id = await failed({ error: 'boom' }, 'abm_day_sync');
    const n = await failedCount();
    expect(await dismissFailedRun(id)).toBe(true);
    expect(await failedCount()).toBe(n - 1);
    expect((await one(`select status from sync_runs where id=$1`, [id]))!.status).toBe('dismissed');
    expect(await dismissFailedRun(id)).toBe(false);
    expect(await dismissFailedRun('not-a-uuid')).toBe(false);
  });
});

describe('comparison list', () => {
  it('leaves out retired offers that redirect to another offer', async () => {
    const z = await one(`select id from offers where slug='zenbusiness'`);
    const br = await one(`select id, destination_url, redirect_to_offer_id from offers where slug='business-registration'`);
    expect(z && br).toBeTruthy();
    await q(`update offers set destination_url='https://secure.money.com/pr/test-br', redirect_to_offer_id=$2 where id=$1`, [br!.id, z!.id]);
    try {
      const rows = await comparisonStatus();
      expect(rows.find((r) => r.offer_id === br!.id)).toBeUndefined();
    } finally {
      await q(`update offers set destination_url=$2, redirect_to_offer_id=$3 where id=$1`, [br!.id, br!.destination_url, br!.redirect_to_offer_id]);
    }
  });
});

describe('next payout date', () => {
  it('is the next 30th on or after today', () => {
    expect(nextPayoutDate(new Date('2026-12-01T18:00:00Z'))).toBe('2026-12-30');
    expect(nextPayoutDate(new Date('2026-12-31T18:00:00Z'))).toBe('2027-01-30');
  });
});
