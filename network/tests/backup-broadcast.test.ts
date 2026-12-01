import './helpers';
import { describe, it, expect, beforeAll } from 'vitest';
import { NextRequest } from 'next/server';
import { makePartner, offer, makeClick, setPosting } from './helpers';
import { q, one, asPartner } from '../lib/db';
import { ingestConversion } from '../lib/ledger';
import { duePeriods, runJob, tick } from '../lib/scheduler';
import {
  payoutDateForMonth, nextPayoutDate, buildCreatorLedger, csvCell, creatorsCsv, extractBackupJson, backupText, runBackup, storeBackup,
  BACKUP_START, BACKUP_END, BACKUPS_KEPT, type CreatorLedger,
} from '../lib/backup';
import { audience, queueBroadcast, processBroadcastQueue, saveDraft, broadcastSchema, RATE_PER_MIN } from '../lib/broadcast';
import { normalizePhone } from '../lib/sms';

async function owner() {
  const email = `owner-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  await q(`insert into users(email, role) values ($1,'owner') on conflict do nothing`, [email]);
  return email;
}
/** Push every earlier broadcast send out of the rolling one-minute window so each test starts with a full allowance. */
const resetRate = () => q(`update broadcast_recipients set sent_at = sent_at - interval '5 minutes', claimed_at = claimed_at - interval '5 minutes' where sent_at is not null`);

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

  it('counts posted revenue only (next-day posting hides unposted days)', async () => {
    await setPosting('next_day');
    try {
      const r = (await buildCreatorLedger(NOW)).creators.find((c) => c.partner_id === pid)!;
      // Real now() is long before 2031: none of these future-dated rows are posted yet.
      expect(r.net_lifetime_cents).toBe(0);
      const posted = (await one(`select coalesce(sum(net_cents),0)::int n from posted_ledger where partner_id=$1`, [pid]))!.n;
      expect(posted).toBe(0);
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
  it('is due once a day from 22:00 Los Angeles (PST and PDT)', () => {
    expect(duePeriods(new Date('2026-12-02T05:59:00Z')).some((d) => d.kind === 'nightly')).toBe(false); // 21:59 PST
    expect(duePeriods(new Date('2026-12-02T06:00:00Z'))).toContainEqual({ kind: 'nightly', period: '2026-12-01' }); // 22:00 PST
    expect(duePeriods(new Date('2026-12-02T07:30:00Z'))).toContainEqual({ kind: 'nightly', period: '2026-12-01' }); // 23:30 PST
    expect(duePeriods(new Date('2026-12-02T08:30:00Z')).some((d) => d.kind === 'nightly')).toBe(false); // 00:30 next day
    expect(duePeriods(new Date('2026-07-02T05:00:00Z'))).toContainEqual({ kind: 'nightly', period: '2026-07-01' }); // 22:00 PDT
    expect(duePeriods(new Date('2026-07-02T04:59:00Z')).some((d) => d.kind === 'nightly')).toBe(false);
  });

  it('runs once per day: emails the owner with attachments + parseable JSON and stores a copy', async () => {
    const to = await owner();
    const before = Number((await one(`select count(*)::int n from backups`))!.n);
    const t1 = await tick(new Date('2032-03-03T06:30:00Z')); // 22:30 PST Mar 2
    const t2 = await tick(new Date('2032-03-03T07:10:00Z'));
    expect((t1 as any).nightly.ran).toBe(true);
    expect((t1 as any).nightly.error).toBeUndefined();
    expect((t2 as any).nightly.ran).toBe(false);
    expect(await runJob('nightly', '2032-03-02', 'cron')).toEqual({ ran: false });
    const runs = await q(`select status from sync_runs where kind='cron_nightly' and detail->>'period'='2032-03-02'`);
    expect(runs.map((r: any) => r.status)).toEqual(['ok']);
    expect(Number((await one(`select count(*)::int n from backups`))!.n)).toBe(Math.min(before + 1, BACKUPS_KEPT));

    const e = (await one(`select * from emails where template='nightly_backup' and to_email=$1 order by created_at desc limit 1`, [to]))!;
    expect(e.subject).toMatch(/^Noblevant nightly backup — \d{4}-\d{2}-\d{2}$/);
    expect(e.attachments.map((a: any) => a.filename)).toEqual(['creators.csv', 'totals.csv', 'backup.json']);
    const parsed = extractBackupJson(e.text_body)!;
    expect(parsed).not.toBeNull();
    const stored = (await one<{ data: CreatorLedger }>(`select data from backups where id=$1`, [e.related_id]))!.data;
    expect(parsed).toEqual(stored);
    expect(JSON.parse(e.attachments[2].content)).toEqual(stored);
    expect(e.html).toContain(BACKUP_START);
    expect(e.html).toContain('Creator net this month');
  });

  it('marker parsing tolerates surrounding mail text and rejects broken payloads', () => {
    const l = { version: 1, taken_at: 'x', date: '2030-01-01', report_tz: 'America/Los_Angeles', next_payout: '2030-01-30', totals: {} as any, creators: [] } as CreatorLedger;
    const text = `> forwarded\n${backupText('Noblevant', l)}\n-- \nsignature`;
    expect(extractBackupJson(text)).toEqual(l);
    expect(extractBackupJson('no markers here')).toBeNull();
    expect(extractBackupJson(`${BACKUP_START}{"broken":${BACKUP_END}`)).toBeNull();
  });

  it('keeps only the last 60 backups', async () => {
    const l = await buildCreatorLedger(new Date());
    for (let i = 0; i < BACKUPS_KEPT + 3; i++) await storeBackup({ ...l, taken_at: new Date(Date.now() - i * 60000).toISOString() });
    expect(Number((await one(`select count(*)::int n from backups`))!.n)).toBe(BACKUPS_KEPT);
  });

  it('manual runBackup returns the stored id', async () => {
    await owner();
    const out = await runBackup(new Date());
    expect(await one(`select 1 from backups where id=$1`, [out.backup_id])).not.toBeNull();
    expect(out.emailed).toBeGreaterThan(0);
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
