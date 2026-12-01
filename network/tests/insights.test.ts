import { describe, it, expect, beforeAll } from 'vitest';
import { NextRequest } from 'next/server';
import { q, one } from '../lib/db';
import { makePartner, offer, makeClick } from './helpers';
import { ingestConversion } from '../lib/ledger';
import {
  parseCount, roundNice, growth, networkInsights, brandSafe, createMediaKit, openMediaKit, revokeMediaKit,
  weeklyReportText, snapshotWeek, sendWeeklyReport, weeklySnapshotJob, metricsCsv,
} from '../lib/insights';

let p1: any, p2: any;

beforeAll(async () => {
  const o = await offer('business-registration');
  p1 = await makePartner();
  p2 = await makePartner();
  await q(`update partners set display_name='Secret Name One', socials=$2, profile=$3 where id=$1`,
    [p1.id, JSON.stringify([{ platform: 'tiktok', handle: '@secrethandle', followers: '85k', avg_views: '12k' }, { platform: 'instagram', handle: '@secretig', followers: 7000 }]), JSON.stringify({ primary_platform: 'tiktok' })]);
  await q(`update partners set display_name='Secret Name Two', socials=$2 where id=$1`, [p2.id, JSON.stringify([{ platform: 'youtube', handle: '@yt', followers: '1.2M' }])]);
  const c1 = await makeClick(p1.id, o.id, 3600);
  await makeClick(p1.id, o.id, 3500);
  await makeClick(p1.id, o.id, 3400);
  await makeClick(p2.id, o.id, 3300);
  await q(`update clicks set source='tiktok' where partner_id=$1`, [p1.id]);
  await ingestConversion({ source: 'postback', clickId: c1, externalId: 'ins-tx-1', status: 'approved', grossCents: 70000 });
  // House revenue: network revenue with no creator (owner's own traffic).
  await q(`insert into conversions(source, dedupe_key, status, gross_cents, occurred_at) values ('api','ins-house-1','approved',5123, now() - interval '1 hour')`);
  await q(`insert into users(email, role) values ('owner-insights@example.com','owner') on conflict do nothing`);
});

describe('helpers', () => {
  it('parses self-reported counts', () => {
    expect(parseCount('85k')).toBe(85000);
    expect(parseCount('1.2M')).toBe(1200000);
    expect(parseCount('10,000')).toBe(10000);
    expect(parseCount(3500)).toBe(3500);
    expect(parseCount('lots')).toBe(0);
  });
  it('rounds for outside eyes', () => {
    expect(roundNice(42)).toBe(42);
    expect(roundNice(456)).toBe(460);
    expect(roundNice(12345)).toBe(12000);
    expect(roundNice(1290000)).toBe(1300000);
  });
  it('computes growth', () => {
    expect(growth(150, 100)).toBe(50);
    expect(growth(5, 0)).toBeNull();
    expect(growth(0, 0)).toBe(0);
  });
});

describe('network insights aggregation', () => {
  it('totals clicks, conversions, revenue, house and reach correctly', async () => {
    const i = await networkInsights('all', false);
    expect(i.totals.clicks).toBe(4);
    expect(i.totals.conversions).toBe(1);
    expect(i.totals.gross).toBe(70000);
    expect(i.totals.partnerNet + i.totals.platform).toBe(70000);
    expect(i.totals.house).toBe(5123);
    expect(i.totals.cvr).toBe(25);
    expect(i.reach.followers).toBe(85000 + 7000 + 1200000);
    expect(i.creators.active).toBeGreaterThanOrEqual(2);
    const tiktok = i.sources.find((s) => s.key === 'tiktok')!;
    expect(tiktok.clicks).toBe(3);
    expect(tiktok.conversions).toBe(1);
    expect(i.topCreators[0].id).toBe(p1.id);
    expect(i.topCreators[0].anon).toBe('Creator A');
    expect(i.topCreators[0].platform).toBe('TikTok');
    expect(i.hours.reduce((s, h) => s + h.clicks, 0)).toBe(4);
    expect(i.verticals.find((v) => v.conversions === 1)?.gross).toBe(70000);
  });

  it('brand-safe projection contains no PII, ids or money', async () => {
    const i = await networkInsights('all', false);
    const bs = brandSafe(i, { topCreators: true });
    const s = JSON.stringify(bs);
    for (const secret of ['Secret Name', '@secret', 'secrethandle', p1.id, p2.id, p1.email, p2.email, '70000', '5123', '700.00', '51.23']) expect(s).not.toContain(secret);
    expect(s).not.toMatch(/gross|net_cents|platform_cents|cut_bps|revenue|payout/i);
    expect(bs.top_creators?.[0].label).toBe('Creator A');
    expect(bs.top_creators?.[0].audience).toBe('85K');
    expect(bs.audience.self_reported).toBe(true);
    expect(bs.performance.clicks).toBe(4);
    const csv = metricsCsv(bs);
    expect(csv.split('\n')[0]).toBe('section,metric,value');
    expect(csv).not.toContain('Secret Name');
  });
});

describe('media kits', () => {
  it('creates an unguessable link, counts views, and revokes', async () => {
    const kit = await createMediaKit({ title: 'Test kit', range: 'all', topCreators: true, days: 30 });
    expect(kit.token.length).toBeGreaterThanOrEqual(30);
    const stored: any = await one(`select token_hash, metrics from media_kits where id=$1`, [kit.id]);
    expect(stored.token_hash).not.toBe(kit.token);
    expect(JSON.stringify(stored.metrics)).not.toContain('Secret Name');
    const open1 = await openMediaKit(kit.token);
    expect(open1?.title).toBe('Test kit');
    await openMediaKit(kit.token);
    expect((await one<any>(`select views from media_kits where id=$1`, [kit.id]))!.views).toBe(2);
    expect(await openMediaKit(kit.token.slice(0, -1) + (kit.token.endsWith('A') ? 'B' : 'A'))).toBeNull();
    expect(await openMediaKit('../../etc')).toBeNull();
    await revokeMediaKit(kit.id);
    expect(await openMediaKit(kit.token)).toBeNull();
  });
  it('expired links do not open', async () => {
    const kit = await createMediaKit({ title: 'Old', range: 'all', topCreators: false, days: 1 });
    await q(`update media_kits set expires_at = now() - interval '1 minute' where id=$1`, [kit.id]);
    expect(await openMediaKit(kit.token)).toBeNull();
  });
});

describe('weekly snapshots and report email', () => {
  it('report text has a parseable JSON block between the markers', async () => {
    const i = await networkInsights('all', false);
    const cur = brandSafe(i, { topCreators: true });
    const txt = weeklyReportText(cur, cur, '2026-11-23');
    const m = txt.match(/---METRICS-JSON---\n([\s\S]*?)\n---END---/);
    expect(m).toBeTruthy();
    const parsed = JSON.parse(m![1]);
    expect(parsed.week_start).toBe('2026-11-23');
    expect(parsed.current.performance.clicks).toBe(4);
    expect(txt).toContain('Clicks: 4 (WoW +0%)');
  });

  it('snapshots a week once and emails the owners the brand-safe report', async () => {
    const first = await snapshotWeek('2026-11-23');
    expect(first?.metrics.brand_safe).toBeTruthy();
    expect(await snapshotWeek('2026-11-23')).toBeNull(); // idempotent
    const n = await sendWeeklyReport('2026-11-23');
    expect(n).toBeGreaterThanOrEqual(1);
    const e: any = await one(`select subject, html from emails where template='weekly_network_report' order by created_at desc limit 1`);
    expect(e.subject.startsWith('Noblevant weekly network report')).toBe(true);
    expect(e.subject).toContain('week of 2026-11-23');
    expect(e.html).toContain('---METRICS-JSON---');
    expect(e.html).toContain('---END---');
    expect(e.html).not.toContain('Secret Name');
  });

  it('Monday 6am+ job runs once per week; other days do nothing', async () => {
    const tuesday = new Date('2026-12-01T18:00:00Z');
    expect(await weeklySnapshotJob(tuesday)).toBe(0);
    const mondayEarly = new Date('2026-11-30T12:00:00Z'); // 04:00 PST
    expect(await weeklySnapshotJob(mondayEarly)).toBe(0);
    const monday = new Date('2026-11-30T15:00:00Z'); // 07:00 PST
    expect(await weeklySnapshotJob(monday)).toBe(1);
    expect(await weeklySnapshotJob(monday)).toBe(0);
    expect(await one(`select 1 from network_snapshots where week_start='2026-11-23'`)).toBeTruthy();
  });
});

describe('weekly insights API', () => {
  it('requires the bearer token (or an admin session)', async () => {
    const { GET } = await import('../app/api/insights/weekly/route');
    process.env.INSIGHTS_TOKEN = 'test-insights-token-0123456789';
    const noAuth = await GET(new NextRequest('http://localhost/api/insights/weekly?weeks=4', { headers: { 'x-forwarded-for': '1.1.1.1' } }));
    expect(noAuth.status).toBe(401);
    const bad = await GET(new NextRequest('http://localhost/api/insights/weekly', { headers: { authorization: 'Bearer wrong-token-0123456789xxxxx', 'x-forwarded-for': '1.1.1.2' } }));
    expect(bad.status).toBe(401);
    const ok = await GET(new NextRequest('http://localhost/api/insights/weekly?weeks=4', { headers: { authorization: `Bearer ${process.env.INSIGHTS_TOKEN}`, 'x-forwarded-for': '1.1.1.3' } }));
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(Array.isArray(body.weeks)).toBe(true);
    expect(body.current_week.performance).toBeTruthy();
    expect(JSON.stringify(body.current_week)).not.toContain('Secret Name');
  });
});
