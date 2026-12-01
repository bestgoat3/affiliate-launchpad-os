import './helpers';
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { makePartner, offer, makeClick, setPosting } from './helpers';
import { q, one, asPartner } from '../lib/db';
import { ingestConversion } from '../lib/ledger';
import { duePeriods, runJob, tick, claim, NIGHTLY_MAX_RUNS } from '../lib/scheduler';
import {
  payoutDateForMonth, nextPayoutDate, buildCreatorLedger, csvCell, creatorsCsv, extractBackupJson, backupText, runBackup, storeBackup,
  BACKUP_START, BACKUP_END, BACKUPS_KEPT, MANUAL_BACKUPS_KEPT, BACKUP_SEND_ATTEMPTS, type CreatorLedger,
} from '../lib/backup';
import { audience, queueBroadcast, processBroadcastQueue, saveDraft, broadcastSchema, phoneListCsv, RATE_PER_MIN } from '../lib/broadcast';
import { normalizePhone, SMS_MAX } from '../lib/sms';

async function owner() {
  const email = `owner-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  await q(`insert into users(email, role) values ($1,'owner') on conflict do nothing`, [email]);
  return email;
}
/** Push every earlier broadcast send out of the rolling one-minute window so each test starts with a full allowance. */
const resetRate = () => q(`update broadcast_recipients set sent_at = sent_at - interval '5 minutes', claimed_at = claimed_at - interval '5 minutes' where sent_at is not null`);

/** Stub the Resend and Twilio HTTP APIs (other hosts pass through). `fail` decides which sends the provider rejects. */
function stubProviders(fail: (to: string) => boolean = () => false) {
  const resend: any[] = [];
  const twilio: URLSearchParams[] = [];
  const real = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  vi.stubGlobal('fetch', async (url: any, init: any) => {
    const u = String(url);
    if (u.startsWith('https://api.resend.com/')) {
      const body = JSON.parse(init.body);
      resend.push(body);
      const bad = fail(body.to);
      return new Response(JSON.stringify(bad ? { message: 'rejected' } : { id: `re_${resend.length}` }), { status: bad ? 422 : 200 });
    }
    if (u.startsWith('https://api.twilio.com/')) {
      const body = new URLSearchParams(init.body);
      twilio.push(body);
      return new Response(JSON.stringify({ sid: `SM${twilio.length}` }), { status: 201 });
    }
    return real(url, init);
  });
  return { resend, twilio, restore: () => { vi.unstubAllGlobals(); delete process.env.RESEND_API_KEY; } };
}

describe('net-30 payout dates', () => {
  it('pays month M on the 30th of M+1, or its last day when shorter', () => {
    expect(payoutDateForMonth(2026, 12)).toBe('2027-01-30');
    expect(payoutDateForMonth(2027, 1)).toBe('2027-02-28');
    expect(payoutDateForMonth(2028, 1)).toBe('2028-02-29');
    expect(payoutDateForMonth(2026, 3)).toBe('2026-04-30');
    expect(payoutDateForMonth(2026, 4)).toBe('2026-05-30');
    expect(payoutDateForMonth(2026, 11)).toBe('2026-12-30');
    expect(() => payoutDateForMonth(2026, 13)).toThrow();
  });
  it('next payout is the soonest one on or after today (Los Angeles days)', () => {
    expect(nextPayoutDate(new Date('2026-12-01T20:00:00Z'))).toBe('2026-12-30');
    expect(nextPayoutDate(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-30');
    expect(nextPayoutDate(new Date('2027-02-28T20:00:00Z'))).toBe('2027-02-28');
    expect(nextPayoutDate(new Date('2027-03-01T20:00:00Z'))).toBe('2027-03-30');
    // 2027-01-31 03:00Z is still Jan 30 in Los Angeles: December's payout day.
    expect(nextPayoutDate(new Date('2027-01-31T03:00:00Z'))).toBe('2027-01-30');
  });
});

describe('creator ledger snapshot', () => {
  const NOW = new Date('2031-05-15T19:00:00Z'); // 12:00 PDT, May 15
  let pid = '';
  beforeAll(async () => {
    const p = await makePartner({ cut: 3000 });
    pid = p.id;
    await q(`update partners set profile = $2, socials = $3 where id=$1`, [pid, JSON.stringify({ legal_name: 'Ana Lopez', phone: '(555) 201-3344', primary_platform: 'tiktok' }),
      JSON.stringify([{ platform: 'tiktok', handle: 'analopez' }, { platform: 'instagram', handle: 'ana.money' }])]);
    const o = await offer();
    const at = ['2031-05-15T17:00:00Z', '2031-05-14T17:00:00Z', '2031-05-15T06:30:00Z', '2031-05-02T17:00:00Z', '2031-04-20T17:00:00Z'];
    for (const [i, ts] of at.entries()) {
      const click = await makeClick(pid, o.id);
      await ingestConversion({ source: 'postback', clickId: click, externalId: `bk-${pid}-${i}`, status: i === 4 ? 'approved' : 'pending', grossCents: 10000, occurredAt: new Date(ts) });
    }
    const rev = await makeClick(pid, o.id);
    await ingestConversion({ source: 'postback', clickId: rev, externalId: `bk-${pid}-rev`, status: 'reversed', grossCents: 10000, occurredAt: new Date('2031-05-15T17:00:00Z') });
    await makePartner({ demo: true });
  });

  it('net earnings by report-timezone day / month match posted_ledger', async () => {
    const l = await buildCreatorLedger(NOW);
    const r = l.creators.find((c) => c.partner_id === pid)!;
    expect(r.net_today_cents).toBe(7000);
    expect(r.net_yesterday_cents).toBe(14000); // 05-14 10:00 PDT and 05-14 23:30 PDT
    expect(r.net_mtd_cents).toBe(28000);
    expect(r.net_last_month_cents).toBe(7000);
    expect(r.net_lifetime_cents).toBe(35000);
    const direct = (await one(`select coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::int life,
      coalesce(sum(net_cents) filter (where status='pending'),0)::int pending, coalesce(sum(net_cents) filter (where status='approved' and payout_id is null),0)::int owed,
      count(*) filter (where kind='commission' and status <> 'reversed')::int conv from posted_ledger where partner_id=$1`, [pid]))!;
    expect(r.net_lifetime_cents).toBe(direct.life);
    expect(r.pending_cents).toBe(direct.pending);
    expect(r.owed_cents).toBe(direct.owed);
    expect(r.conversions_lifetime).toBe(direct.conv);
    expect(r.conversions_mtd).toBe(4);
    expect(r.clicks_lifetime).toBe(6);
    expect(r.epc_lifetime_cents).toBe(Math.round(35000 / 6));
    expect(r).toMatchObject({ legal_name: 'Ana Lopez', phone: '(555) 201-3344', primary_platform: 'TikTok', cut_pct: 30, next_payout: '2031-05-30' });
    expect(r.handles).toBe('TikTok: @analopez; Instagram: @ana.money');
    // Demo partners never appear; totals are the sum of the rows.
    expect(l.creators.every((c) => !c.display_name.startsWith('demo'))).toBe(true);
    expect(l.totals.net_lifetime_cents).toBe(l.creators.reduce((s, c) => s + c.net_lifetime_cents, 0));
    expect(l.totals.creators).toBe(l.creators.length);
    expect(l.date).toBe('2031-05-15');
  });

  it('counts everything up to the snapshot instant, posted or not (next-day posting still shows today)', async () => {
    await setPosting('next_day');
    try {
      const r = (await buildCreatorLedger(NOW)).creators.find((c) => c.partner_id === pid)!;
      // Real now() is long before 2031, so none of these rows are posted yet, but the end-of-day snapshot counts them.
      const posted = (await one(`select coalesce(sum(net_cents),0)::int n from posted_ledger where partner_id=$1`, [pid]))!.n;
      expect(posted).toBe(0);
      expect(r).toMatchObject({ net_today_cents: 7000, net_yesterday_cents: 14000, net_mtd_cents: 28000, net_lifetime_cents: 35000 });
      // Nothing after the snapshot instant: at 09:00 PDT May 15 today's 10:00 PDT sale has not happened yet.
      const early = (await buildCreatorLedger(new Date('2031-05-15T16:00:00Z'))).creators.find((c) => c.partner_id === pid)!;
      expect(early.net_today_cents).toBe(0);
      expect(early.net_lifetime_cents).toBe(28000);
      expect(early.clicks_lifetime).toBe(6); // clicks are real-time (2026), all before the instant
    } finally { await setPosting('instant'); }
  });

  it("the default next-day posting still reports today's earnings at 22:00", async () => {
    await setPosting('next_day');
    try {
      const p = await makePartner({ cut: 2000 });
      const o = await offer();
      const click = await makeClick(p.id, o.id, 5);
      await ingestConversion({ source: 'postback', clickId: click, externalId: `today-${p.id}`, status: 'pending', grossCents: 10000, occurredAt: new Date(Date.now() - 1000) });
      expect((await one(`select coalesce(sum(net_cents),0)::int n from posted_ledger where partner_id=$1`, [p.id]))!.n).toBe(0);
      const l = await buildCreatorLedger(new Date());
      const r = l.creators.find((c) => c.partner_id === p.id)!;
      expect(r.net_today_cents).toBe(8000);
      expect(r.net_mtd_cents).toBe(8000);
      expect(r.clicks_today).toBe(1);
      expect(r.epc_lifetime_cents).toBe(8000);
      expect(l.totals.net_today_cents).toBeGreaterThanOrEqual(8000);
    } finally { await setPosting('instant'); }
  });

  it('house revenue (no creator) counts toward gross and profit, not creator totals', async () => {
    await ingestConversion({ source: 'manual', externalId: `house-${Date.now()}`, status: 'approved', grossCents: 5000, occurredAt: new Date('2031-05-10T17:00:00Z') });
    const l = await buildCreatorLedger(NOW);
    expect(l.totals.house_mtd_cents).toBeGreaterThanOrEqual(5000);
    expect(l.totals.gross_mtd_cents - l.totals.partner_mtd_cents - l.totals.profit_mtd_cents).toBe(0);
  });
});

describe('CSV safety', () => {
  it('neutralises formula injection and quotes properly', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('+15551234567')).toBe(`'+15551234567`);
    expect(csvCell('-2+3')).toBe(`'-2+3`);
    expect(csvCell('@SUM(A1)')).toBe(`'@SUM(A1)`);
    expect(csvCell('\tcmd')).toBe(`'\tcmd`);
    expect(csvCell(-12.5)).toBe('-12.5');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell(true)).toBe('yes');
    expect(csvCell(null)).toBe('');
  });
  it('creator names cannot become formulas in creators.csv', async () => {
    const p = await makePartner();
    await q(`update partners set display_name='=cmd|'' /C calc''!A0' where id=$1`, [p.id]);
    const csv = creatorsCsv(await buildCreatorLedger(new Date()));
    const line = csv.split('\r\n').find((x) => x.includes('cmd|'))!;
    expect(line.startsWith(`'=cmd`) || line.startsWith(`"'=cmd`)).toBe(true);
    expect(csv.split('\r\n').some((x) => x.startsWith('NETWORK TOTAL'))).toBe(true);
  });
});

describe('nightly backup job', () => {
  it('is due for the most recent 22:00 (report timezone), so a missed night is caught up, not skipped', () => {
    const nightly = (d: string, tz?: string) => duePeriods(new Date(d), tz).filter((x) => x.kind === 'nightly').map((x) => x.period);
    expect(nightly('2026-12-02T05:59:00Z')).toEqual(['2026-11-30']); // 21:59 PST Dec 1: still yesterday's period
    expect(nightly('2026-12-02T06:00:00Z')).toEqual(['2026-12-01']); // 22:00 PST
    expect(nightly('2026-12-02T07:30:00Z')).toEqual(['2026-12-01']); // 23:30 PST
    expect(nightly('2026-12-02T08:30:00Z')).toEqual(['2026-12-01']); // 00:30 next day: catch-up if 22:00-24:00 was missed
    expect(nightly('2026-07-02T05:00:00Z')).toEqual(['2026-07-01']); // 22:00 PDT
    expect(nightly('2026-07-02T04:59:00Z')).toEqual(['2026-06-30']);
    expect(nightly('2027-01-01T06:00:00Z')).toEqual(['2026-12-31']);
    expect(nightly('2027-01-01T05:00:00Z')).toEqual(['2026-12-30']);
    // Report timezone New York: 22:00 ET, not 22:00 PT (which would be 01:00 ET the next day).
    expect(nightly('2026-12-02T03:00:00Z', 'America/New_York')).toEqual(['2026-12-01']); // 22:00 EST
    expect(nightly('2026-12-02T02:59:00Z', 'America/New_York')).toEqual(['2026-11-30']);
    expect(nightly('2026-12-02T06:00:00Z', 'America/New_York')).toEqual(['2026-12-01']); // 01:00 EST Dec 2: still Dec 1's
  });

  it('tick uses the report timezone setting for the nightly period', async () => {
    await q(`insert into settings(key, value) values ('report_timezone', '"America/New_York"') on conflict (key) do update set value = excluded.value`);
    try {
      const t = await tick(new Date('2032-05-06T02:30:00Z')); // 22:30 EDT May 5 (19:30 PDT)
      expect((t as any).nightly.ran).toBe(true);
      const b = (await one(`select data from backups where period='2032-05-05'`))!;
      expect(b.data.date).toBe('2032-05-05');
      expect(b.data.report_tz).toBe('America/New_York');
    } finally { await q(`delete from settings where key='report_timezone'`); }
  });

  it('runs once per day: emails the owner with attachments + parseable JSON and stores a copy (the emails log keeps the summary only)', async () => {
    const to = await owner();
    const stub = stubProviders();
    try {
      const t1 = await tick(new Date('2032-03-03T06:30:00Z')); // 22:30 PST Mar 2
      const t2 = await tick(new Date('2032-03-03T07:10:00Z'));
      expect((t1 as any).nightly.ran).toBe(true);
      expect((t1 as any).nightly.error).toBeUndefined();
      expect((t2 as any).nightly.ran).toBe(false);
      expect(await runJob('nightly', '2032-03-02', 'cron')).toEqual({ ran: false });
      const runs = await q(`select status from sync_runs where kind='cron_nightly' and detail->>'period'='2032-03-02'`);
      expect(runs.map((r: any) => r.status)).toEqual(['ok']);
      expect((await q(`select 1 from backups where period='2032-03-02'`)).length).toBe(1);

      const e = (await one(`select * from emails where template='nightly_backup' and to_email=$1 order by created_at desc limit 1`, [to]))!;
      expect(e.status).toBe('sent');
      expect(e.subject).toMatch(/^Noblevant nightly backup — \d{4}-\d{2}-\d{2}$/);
      const stored = (await one<{ data: CreatorLedger }>(`select data from backups where id=$1`, [e.related_id]))!.data;
      expect(stored.date).toBe('2032-03-02');
      // What was sent: attachments, JSON in the text between markers, appendix in the html.
      const sent = stub.resend.find((r) => r.to === to && /nightly backup/.test(r.subject))!;
      expect(sent.attachments.map((a: any) => a.filename)).toEqual(['creators.csv', 'totals.csv', 'backup.json']);
      expect(JSON.parse(Buffer.from(sent.attachments[2].content, 'base64').toString('utf8'))).toEqual(stored);
      expect(extractBackupJson(sent.text)).toEqual(stored);
      expect(sent.html).toContain(BACKUP_START);
      expect(sent.html).toContain('Creator net this month');
      // What the emails log keeps: no creator data (it lives in `backups`, with its retention).
      expect(e.attachments.map((a: any) => a.filename)).toEqual(['creators.csv', 'totals.csv', 'backup.json']);
      expect(e.attachments.every((a: any) => a.content === undefined)).toBe(true);
      expect(extractBackupJson(e.text_body ?? '')).toBeNull();
      expect(e.html).not.toContain(BACKUP_START);
      expect(e.html).toContain('Creator net this month');
      for (const c of stored.creators.filter((c) => c.email)) {
        expect(e.html).not.toContain(c.email);
        expect(e.text_body).not.toContain(c.email);
      }
      // The data leaving the system is in the audit log.
      const a = (await one(`select * from audit_log where action='backup.nightly' and target=$1`, [e.related_id]))!;
      expect(a.detail).toMatchObject({ period: '2032-03-02', ok: true });
    } finally { stub.restore(); }
  });

  it('a backup the provider did not deliver marks the run failed (stored, not reported as emailed)', async () => {
    await owner();
    // No RESEND_API_KEY: emails are only logged, so nobody actually receives the backup.
    const r = await runJob('nightly', '2032-06-01', 'cron', new Date('2032-06-02T05:30:00Z'));
    expect(r.ran).toBe(true);
    expect(r.error).toMatch(/not emailed/);
    expect((r.out as any).emailed).toBe(0);
    const run = (await one(`select status, detail from sync_runs where kind='cron_nightly' and detail->>'period'='2032-06-01'`))!;
    expect(run.status).toBe('failed');
    expect(run.detail.undelivered.every((u: any) => u.status === 'logged')).toBe(true);
    expect(await one(`select 1 from backups where period='2032-06-01'`)).not.toBeNull();
    // Logged (not configured) is not retried every minute.
    expect(await runJob('nightly', '2032-06-01', 'cron')).toEqual({ ran: false });

    const stub = stubProviders(() => true); // provider rejects everything
    try {
      const out = await runBackup(new Date(), {});
      expect(out.ok).toBe(false);
      expect(out.emailed).toBe(0);
      expect(out.undelivered.every((u) => u.status === 'failed' && /rejected/.test(u.error ?? ''))).toBe(true);
    } finally { stub.restore(); }
  });

  it('a failed send is retried for that recipient only: no duplicate emails, no extra stored backups', async () => {
    const good = await owner();
    const bad = await owner();
    let badTries = 0;
    const stub = stubProviders((to) => to === bad && ++badTries === 1);
    try {
      const period = '2032-07-01';
      const at = new Date('2032-07-02T05:30:00Z');
      const r1 = await runJob('nightly', period, 'scheduler', at);
      expect(r1.error).toMatch(/retrying/);
      expect(await one(`select 1 from job_claims where kind='nightly' and period=$1`, [period])).toBeNull(); // released for retry
      const r2 = await runJob('nightly', period, 'scheduler', at);
      expect(r2.error).toBeUndefined();
      expect((await q(`select 1 from backups where period=$1`, [period])).length).toBe(1);
      const id = (await one(`select id from backups where period=$1`, [period]))!.id;
      expect((await q(`select status from emails where related_id=$1 and to_email=$2`, [id, good])).map((e: any) => e.status)).toEqual(['sent']);
      expect((await q(`select status from emails where related_id=$1 and to_email=$2 order by created_at`, [id, bad])).map((e: any) => e.status)).toEqual(['failed', 'sent']);
      expect(stub.resend.filter((x) => x.to === good)).toHaveLength(1);
      expect((await q(`select status from sync_runs where kind='cron_nightly' and detail->>'period'=$1 order by started_at`, [period])).map((x: any) => x.status)).toEqual(['failed', 'ok']);
      expect(await runJob('nightly', period, 'scheduler', at)).toEqual({ ran: false });
    } finally { stub.restore(); }
  });

  it(`stops retrying a period after ${BACKUP_SEND_ATTEMPTS} attempts per recipient / ${NIGHTLY_MAX_RUNS} failed runs`, async () => {
    const bad = await owner();
    const stub = stubProviders((to) => to === bad);
    try {
      const period = '2032-08-01';
      const at = new Date('2032-08-02T05:30:00Z');
      for (let i = 0; i < NIGHTLY_MAX_RUNS + 2; i++) await runJob('nightly', period, 'scheduler', at);
      const id = (await one(`select id from backups where period=$1`, [period]))!.id;
      expect((await q(`select 1 from emails where related_id=$1 and to_email=$2`, [id, bad])).length).toBe(BACKUP_SEND_ATTEMPTS);
      expect((await q(`select 1 from backups where period=$1`, [period])).length).toBe(1);
      expect(await one(`select 1 from job_claims where kind='nightly' and period=$1 and finished_at is not null`, [period])).not.toBeNull();
      expect((await q(`select 1 from sync_runs where kind='cron_nightly' and detail->>'period'=$1`, [period])).length).toBeLessThanOrEqual(NIGHTLY_MAX_RUNS);
    } finally { stub.restore(); }
  });

  it('a claim left behind by a run that died is taken over once stale; a finished claim never is', async () => {
    await q(`insert into job_claims(kind, period, claimed_at) values ('nightly', 'stale-test', now() - interval '20 minutes')`);
    await q(`insert into sync_runs(kind, detail) values ('cron_nightly', '{"period":"stale-test","trigger":"scheduler"}')`);
    await q(`insert into job_claims(kind, period, claimed_at) values ('nightly', 'fresh-test', now() - interval '2 minutes')`);
    await q(`insert into job_claims(kind, period, claimed_at, finished_at) values ('nightly', 'done-test', now() - interval '3 hours', now() - interval '3 hours')`);
    expect(await claim('nightly', 'fresh-test')).toBe(false);
    expect(await claim('nightly', 'done-test')).toBe(false);
    const r = await runJob('nightly', 'stale-test', 'scheduler').catch((e) => ({ ran: true, error: String(e) }));
    expect(r.ran).toBe(true);
    const runs = await q(`select status, detail from sync_runs where kind='cron_nightly' and detail->>'period'='stale-test' order by started_at`);
    expect(runs[0].status).toBe('failed');
    expect(runs[0].detail.error).toMatch(/interrupted/);
  });

  it('a caught-up night is snapshotted as of the end of that day', async () => {
    await runJob('nightly', '2032-09-10', 'scheduler', new Date('2032-09-11T16:00:00Z')); // 09:00 PDT the next morning
    const b = (await one(`select data from backups where period='2032-09-10'`))!;
    expect(b.data.date).toBe('2032-09-10');
    expect(b.data.taken_at).toBe('2032-09-11T06:59:59.999Z');
  });

  it('marker parsing tolerates surrounding mail text and rejects broken payloads', () => {
    const l = { version: 1, taken_at: 'x', date: '2030-01-01', report_tz: 'America/Los_Angeles', next_payout: '2030-01-30', totals: {} as any, creators: [] } as CreatorLedger;
    const text = `> forwarded\n${backupText('Noblevant', l)}\n-- \nsignature`;
    expect(extractBackupJson(text)).toEqual(l);
    expect(extractBackupJson('no markers here')).toBeNull();
    expect(extractBackupJson(`${BACKUP_START}{"broken":${BACKUP_END}`)).toBeNull();
  });

  it('keeps the last 60 nightly and 20 manual backups; manual runs never push out nightly history', async () => {
    const l = await buildCreatorLedger(new Date());
    for (let i = 0; i < BACKUPS_KEPT + 3; i++) await storeBackup({ ...l, taken_at: new Date(Date.UTC(2040, 0, 1) - i * 86400000).toISOString() }, `keep-${i}`);
    expect(Number((await one(`select count(*)::int n from backups where period is not null`))!.n)).toBe(BACKUPS_KEPT);
    for (let i = 0; i < 100; i++) await storeBackup({ ...l, taken_at: new Date(Date.UTC(2041, 0, 1) + i * 60000).toISOString() });
    expect(Number((await one(`select count(*)::int n from backups where period is not null`))!.n)).toBe(BACKUPS_KEPT);
    expect(Number((await one(`select count(*)::int n from backups where period is null`))!.n)).toBe(MANUAL_BACKUPS_KEPT);
    // Storing the same period twice keeps the first.
    const a = await storeBackup(l, 'keep-0');
    expect(a).toBe((await one(`select id from backups where period='keep-0'`))!.id);
    await q(`delete from backups where taken_at >= '2039-01-01'`);
  });

  it('manual runBackup returns the stored id and is audited, on success and on failure', async () => {
    const to = await owner();
    const stub = stubProviders();
    try {
      const out = await runBackup(new Date());
      expect(await one(`select 1 from backups where id=$1`, [out.backup_id])).not.toBeNull();
      expect(out.emailed).toBeGreaterThan(0);
      expect(out.ok).toBe(true);
      expect(stub.resend.some((r) => r.to === to)).toBe(true);
      expect(await one(`select 1 from audit_log where action='backup.send_now' and target=$1`, [out.backup_id])).not.toBeNull();
    } finally { stub.restore(); }
    const n0 = Number((await one(`select count(*)::int n from audit_log where action='backup.send_now'`))!.n);
    await q(`alter table backups add constraint backups_test_block check (false) not valid`);
    try {
      await expect(runBackup(new Date())).rejects.toThrow();
    } finally { await q(`alter table backups drop constraint backups_test_block`); }
    const a = (await one(`select detail from audit_log where action='backup.send_now' order by id desc limit 1`))!;
    expect(Number((await one(`select count(*)::int n from audit_log where action='backup.send_now'`))!.n)).toBe(n0 + 1);
    expect(a.detail).toMatchObject({ ok: false });
    expect(a.detail.error).toBeTruthy();
  });
});

describe('broadcasts', () => {
  const tag = `bc${Date.now() % 100000}`;
  const ids: Record<string, string> = {};
  beforeAll(async () => {
    const mk = async (k: string, sql: string, params: unknown[] = []) => { const p = await makePartner(); ids[k] = p.id; if (sql) await q(sql.replace('$id', `'${p.id}'`), params); };
    await mk('active_ig', `update partners set tier='Elite', socials='[{"platform":"instagram","handle":"a"}]', last_click_at=now(), profile='{"phone":"555-201-0001","legal_name":"Maya Stone"}', sms_opt_in=true where id=$id`);
    await mk('active_tt', `update partners set tier='Associate', profile='{"primary_platform":"tiktok","phone":"5552010002"}', last_click_at=now() - interval '20 days', sms_opt_in=false where id=$id`);
    await mk('onboarding', `update partners set status='onboarding' where id=$id`);
    await mk('paused', `update partners set status='paused' where id=$id`);
    await mk('removed', `update partners set status='removed' where id=$id`);
    const d = await makePartner({ demo: true }); ids.demo = d.id;
  });
  const mine = (rows: { id: string }[]) => Object.entries(ids).filter(([, id]) => rows.some((r) => r.id === id)).map(([k]) => k).sort();

  it('segments pick the right partners (never demo or removed)', async () => {
    expect(mine(await audience({ kind: 'all_active' }))).toEqual(['active_ig', 'active_tt']);
    expect(mine(await audience({ kind: 'onboarding' }))).toEqual(['onboarding']);
    expect(mine(await audience({ kind: 'tier', tier: 'elite' }))).toEqual(['active_ig']);
    expect(mine(await audience({ kind: 'platform', platform: 'tiktok' }))).toEqual(['active_tt']);
    expect(mine(await audience({ kind: 'platform', platform: 'instagram' }))).toEqual(['active_ig']);
    expect(mine(await audience({ kind: 'inactive_14d' }))).toContain('active_tt');
    expect(mine(await audience({ kind: 'inactive_14d' }))).not.toContain('active_ig');
    expect(mine(await audience({ kind: 'custom', ids: [ids.paused, ids.removed, ids.demo, ids.onboarding] }))).toEqual(['onboarding', 'paused']);
    // SMS: phone on file AND opted in.
    expect(mine(await audience({ kind: 'all_active' }, 'sms'))).toEqual(['active_ig']);
    expect(normalizePhone('(555) 201-0001')).toBe('+15552010001');
    expect(normalizePhone('12')).toBeNull();
  });

  it('validates input (subject for email, 320-char SMS, known segments)', () => {
    expect(broadcastSchema.safeParse({ channel: 'email', subject: '', body: 'x', segment: { kind: 'all_active' } }).success).toBe(false);
    expect(broadcastSchema.safeParse({ channel: 'sms', subject: '', body: 'x'.repeat(321), segment: { kind: 'all_active' } }).success).toBe(false);
    expect(broadcastSchema.safeParse({ channel: 'email', subject: 'Hi', body: 'x', segment: { kind: 'everyone' } }).success).toBe(false);
    expect(broadcastSchema.safeParse({ channel: 'email', subject: 'Hi', body: 'x', segment: { kind: 'custom', ids: ['not-a-uuid'] } }).success).toBe(false);
    expect(broadcastSchema.safeParse({ channel: 'email', subject: 'Hi {{name}}', body: 'Body', segment: { kind: 'tier', tier: 'Elite' } }).success).toBe(true);
  });

  it('is idempotent per recipient, merges fields, brands the footer and logs each send', async () => {
    await resetRate();
    const id = await saveDraft({ channel: 'email', subject: 'Hi {{name}}', body: `Update ${tag}\n\n{{display_name}} made {{month_net}} this month.\n\n[button: Open | https://example.com/app]`,
      segment: { kind: 'custom', ids: [ids.active_ig, ids.active_tt] } }, null);
    expect(await queueBroadcast(id)).toBe(2);
    expect(await queueBroadcast(id)).toBe(2);
    await Promise.all([processBroadcastQueue(), processBroadcastQueue()]);
    await processBroadcastQueue();
    const sent = await q(`select * from emails where related_id=$1 order by to_email`, [id]);
    expect(sent).toHaveLength(2);
    expect(sent.every((e: any) => e.template === 'broadcast')).toBe(true);
    const maya = sent.find((e: any) => e.subject === 'Hi Maya')!;
    expect(maya).toBeTruthy();
    expect(maya.html).toMatch(/Partner \d+ made \$0 this month\./);
    expect(maya.html).toContain('receiving this as a Noblevant partner.');
    expect(maya.html).toContain('href="https://example.com/app"');
    const b = (await one(`select status from broadcasts where id=$1`, [id]))!;
    expect(b.status).toBe('done');
    expect(await queueBroadcast(id)).toBe(2); // done broadcasts are never re-queued
    await processBroadcastQueue();
    expect((await q(`select 1 from emails where related_id=$1`, [id])).length).toBe(2);
  });

  it(`sends at most ${RATE_PER_MIN} per rolling minute`, async () => {
    await resetRate();
    const bulk = await q<{ id: string }>(`insert into partners(slug, display_name, email, status)
      select '${tag}-' || g, 'Bulk ' || g, '${tag}-' || g || '@example.com', 'active' from generate_series(1, 120) g returning id`);
    const id = await saveDraft({ channel: 'email', subject: 'Bulk', body: 'Hello {{name}}', segment: { kind: 'custom', ids: bulk.map((r) => r.id) } }, null);
    expect(await queueBroadcast(id)).toBe(120);
    expect((await processBroadcastQueue()).sent).toBe(RATE_PER_MIN);
    expect((await processBroadcastQueue()).sent).toBe(0);
    await resetRate();
    expect((await processBroadcastQueue()).sent).toBe(RATE_PER_MIN);
    await resetRate();
    expect((await processBroadcastQueue()).sent).toBe(20);
    const c = (await one(`select count(*) filter (where status='sent')::int sent, count(distinct partner_id)::int uniq from broadcast_recipients where broadcast_id=$1`, [id]))!;
    expect(c).toEqual({ sent: 120, uniq: 120 });
    expect((await one(`select count(*)::int n from emails where related_id=$1`, [id]))!.n).toBe(120);
    expect((await one(`select status from broadcasts where id=$1`, [id]))!.status).toBe('done');
  });

  it('phone list export only includes SMS opted-in partners with a usable number', async () => {
    const csv = await phoneListCsv({ kind: 'all_active' });
    expect(csv).toContain('+15552010001'); // active_ig: opted in
    expect(csv).not.toContain('5552010002'); // active_tt: has a phone but never opted in
    expect(csv.split('\r\n').filter((l) => l.includes(',no,'))).toHaveLength(0);
    const tt = await phoneListCsv({ kind: 'platform', platform: 'tiktok' });
    expect(tt).not.toContain('5552010002');
  });

  it('phone lookup never uses an unverified application someone else submitted with the partner email', async () => {
    const tok = () => `tok-${crypto.randomUUID()}`;
    const p = await makePartner();
    await q(`insert into applications(resume_token, email, phone, partner_id, created_at) values ($1,$2,'555-301-0001',$3, now() - interval '2 days')`, [tok(), p.email, p.id]);
    await q(`insert into applications(resume_token, email, phone) values ($1, upper($2), '555-666-0000')`, [tok(), p.email]); // attacker, newer, unlinked
    await q(`update partners set sms_opt_in=true where id=$1`, [p.id]);
    const row = (await audience({ kind: 'custom', ids: [p.id] }, 'sms'))[0];
    expect(normalizePhone(row.phone)).toBe('+15553010001');
    expect((await buildCreatorLedger(new Date())).creators.find((c) => c.partner_id === p.id)!.phone).toBe('555-301-0001');

    // No linked application: an unverified one is ignored, a verified one counts.
    const p2 = await makePartner();
    await q(`update partners set sms_opt_in=true where id=$1`, [p2.id]);
    await q(`insert into applications(resume_token, email, phone) values ($1,$2,'555-666-0001')`, [tok(), p2.email]);
    expect(await audience({ kind: 'custom', ids: [p2.id] }, 'sms')).toHaveLength(0);
    expect((await buildCreatorLedger(new Date())).creators.find((c) => c.partner_id === p2.id)!.phone).toBe('');
    await q(`insert into applications(resume_token, email, phone, answers, created_at) values ($1,$2,'555-301-0002', jsonb_build_object('email_verified_at', now()), now() - interval '1 day')`, [tok(), p2.email]);
    expect(normalizePhone((await audience({ kind: 'custom', ids: [p2.id] }, 'sms'))[0].phone)).toBe('+15553010002');
    // An application linked to a different partner never counts.
    const p3 = await makePartner();
    await q(`insert into applications(resume_token, email, phone, partner_id, answers) values ($1,$2,'555-666-0002',$3, '{"email_verified_at":"2026-01-01"}')`, [tok(), p3.email, p2.id]);
    expect((await buildCreatorLedger(new Date())).creators.find((c) => c.partner_id === p3.id)!.phone).toBe('');
  });

  it('re-checks eligibility at send time: removed, demo or opted-out partners are skipped', async () => {
    await resetRate();
    const ps = [await makePartner(), await makePartner(), await makePartner(), await makePartner()];
    const id = await saveDraft({ channel: 'email', subject: 'Later', body: `Queued ${tag}`, segment: { kind: 'custom', ids: ps.map((p) => p.id) } }, null);
    expect(await queueBroadcast(id)).toBe(4);
    await q(`update partners set status='removed' where id=$1`, [ps[0].id]);
    await q(`update partners set is_demo=true where id=$1`, [ps[1].id]);
    await processBroadcastQueue();
    const rows = await q(`select partner_id, status, error from broadcast_recipients where broadcast_id=$1`, [id]);
    const by = (pid: string) => rows.find((r: any) => r.partner_id === pid);
    expect(by(ps[0].id)).toMatchObject({ status: 'skipped', error: 'partner removed' });
    expect(by(ps[1].id)).toMatchObject({ status: 'skipped', error: 'demo partner' });
    expect(by(ps[2].id)!.status).toBe('sent');
    expect((await q(`select to_email from emails where related_id=$1`, [id])).map((e: any) => e.to_email).sort()).toEqual([ps[2].email, ps[3].email].sort());
    expect((await one(`select status from broadcasts where id=$1`, [id]))!.status).toBe('done');

    // SMS: a partner who replied STOP (admin unticked the opt-in) after queueing gets nothing.
    process.env.TWILIO_ACCOUNT_SID = 'AC1'; process.env.TWILIO_AUTH_TOKEN = 't'; process.env.TWILIO_FROM = '+15550000000';
    const stub = stubProviders();
    try {
      await resetRate();
      const a = await makePartner(); const b = await makePartner();
      await q(`update partners set sms_opt_in=true, profile=jsonb_build_object('phone', case when id=$1 then '555-401-0001' else '555-401-0002' end) where id = any($2::uuid[])`, [a.id, [a.id, b.id]]);
      const sid = await saveDraft({ channel: 'sms', subject: '', body: 'Hi {{name}}', segment: { kind: 'custom', ids: [a.id, b.id] } }, null);
      expect(await queueBroadcast(sid)).toBe(2);
      await q(`update partners set sms_opt_in=false where id=$1`, [b.id]);
      await processBroadcastQueue();
      expect(stub.twilio.map((t) => t.get('To'))).toEqual(['+15554010001']);
      expect((await one(`select status, error from broadcast_recipients where broadcast_id=$1 and partner_id=$2`, [sid, b.id]))).toEqual({ status: 'skipped', error: 'not opted in to SMS' });
    } finally {
      stub.restore();
      delete process.env.TWILIO_ACCOUNT_SID; delete process.env.TWILIO_AUTH_TOKEN; delete process.env.TWILIO_FROM;
    }
  });

  it(`SMS over ${SMS_MAX} characters after merge fields is refused, never cut off; a sent SMS stays sent if its log row fails`, async () => {
    process.env.TWILIO_ACCOUNT_SID = 'AC1'; process.env.TWILIO_AUTH_TOKEN = 't'; process.env.TWILIO_FROM = '+15550000000';
    const stub = stubProviders();
    try {
      await resetRate();
      const p = await makePartner();
      await q(`update partners set sms_opt_in=true, display_name=$2, profile='{"phone":"555-402-0001"}' where id=$1`, [p.id, 'D'.repeat(30)]);
      const body = `{{display_name}} ${'x'.repeat(SMS_MAX - 10 - 17 - 12)} STOP to end`; // 310 raw characters, 324 merged
      expect(body.length).toBe(SMS_MAX - 10);
      expect(broadcastSchema.safeParse({ channel: 'sms', subject: '', body, segment: { kind: 'all_active' } }).success).toBe(true);
      const id = await saveDraft({ channel: 'sms', subject: '', body, segment: { kind: 'custom', ids: [p.id] } }, null);
      await expect(queueBroadcast(id)).rejects.toThrow(/more than 320 characters once merge fields are filled in \(longest 324\)/);
      expect((await one(`select status from broadcasts where id=$1`, [id]))!.status).toBe('draft');

      // Fits at queue time, but the merge field grows before it is sent: refused at send time instead of truncated.
      await q(`update partners set display_name='Short' where id=$1`, [p.id]);
      expect(await queueBroadcast(id)).toBe(1);
      await q(`update partners set display_name=$2 where id=$1`, [p.id, 'D'.repeat(30)]);
      await processBroadcastQueue();
      const r = (await one(`select status, error from broadcast_recipients where broadcast_id=$1`, [id]))!;
      expect(r.status).toBe('failed');
      expect(r.error).toMatch(/324 characters after merge fields/);
      expect(stub.twilio).toHaveLength(0);

      // The SMS goes out, then writing its log row fails: still 'sent'.
      await resetRate();
      const p2 = await makePartner();
      await q(`update partners set sms_opt_in=true, profile='{"phone":"555-402-0002"}' where id=$1`, [p2.id]);
      const id2 = await saveDraft({ channel: 'sms', subject: '', body: 'Hello {{name}}', segment: { kind: 'custom', ids: [p2.id] } }, null);
      expect(await queueBroadcast(id2)).toBe(1);
      await q(`alter table emails add constraint emails_test_block check (template <> 'broadcast_sms') not valid`);
      try { await processBroadcastQueue(); } finally { await q(`alter table emails drop constraint emails_test_block`); }
      expect(stub.twilio).toHaveLength(1);
      const r2 = (await one(`select status, error from broadcast_recipients where broadcast_id=$1`, [id2]))!;
      expect(r2.status).toBe('sent');
      expect(r2.error).toMatch(/log not saved/);
    } finally {
      stub.restore();
      delete process.env.TWILIO_ACCOUNT_SID; delete process.env.TWILIO_AUTH_TOKEN; delete process.env.TWILIO_FROM;
    }
  });

  it('SMS needs Twilio keys', async () => {
    delete process.env.TWILIO_ACCOUNT_SID;
    await expect(saveDraft({ channel: 'sms', subject: '', body: 'hi', segment: { kind: 'all_active' } }, null)).rejects.toThrow(/SMS is not configured/);
  });
});

describe('access control', () => {
  it('download and phone-list routes are admin + 2FA only', async () => {
    const { GET: download } = await import('../app/admin/backup/download/route');
    const { GET: phones } = await import('../app/admin/broadcast/phones/route');
    expect((await download(new NextRequest('http://localhost/admin/backup/download?file=json'))).status).toBe(403);
    expect((await download(new NextRequest('http://localhost/admin/backup/download?file=creators'))).status).toBe(403);
    expect((await phones(new NextRequest('http://localhost/admin/broadcast/phones?segment=all_active'))).status).toBe(403);
  });
  it('server actions require an admin session', async () => {
    const backup = await import('../app/admin/backup/actions');
    const bc = await import('../app/admin/broadcast/actions');
    const fd = new FormData();
    fd.set('channel', 'email'); fd.set('subject', 'x'); fd.set('body', 'y'); fd.set('segment', 'all_active');
    const n0 = Number((await one(`select count(*)::int n from broadcasts`))!.n);
    await expect(backup.sendBackupNow()).rejects.toThrow();
    await expect(bc.saveBroadcast(fd)).rejects.toThrow();
    await expect(bc.sendBroadcast(fd)).rejects.toThrow();
    expect(Number((await one(`select count(*)::int n from broadcasts`))!.n)).toBe(n0);
  });
  it('partner role still cannot read backups, broadcasts or the SMS flag (RLS + grants unchanged)', async () => {
    const p = await makePartner();
    await expect(asPartner(p.id, (t) => t.query(`select * from backups`))).rejects.toThrow();
    await expect(asPartner(p.id, (t) => t.query(`select * from broadcasts`))).rejects.toThrow();
    await expect(asPartner(p.id, (t) => t.query(`select * from broadcast_recipients`))).rejects.toThrow();
    await expect(asPartner(p.id, (t) => t.query(`select sms_opt_in from partners`))).rejects.toThrow();
    const own = await asPartner(p.id, (t) => t.query(`select id from partners`));
    expect(own.map((r: any) => r.id)).toEqual([p.id]);
  });
});
