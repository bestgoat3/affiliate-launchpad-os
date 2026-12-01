import './helpers';
import { describe, it, expect } from 'vitest';
import { makePartner, offer } from './helpers';
import { q, one } from '../lib/db';
import { duePeriods, claim, runJob, tick, laParts } from '../lib/scheduler';
import { ensureDefaultLinks, ensureLinksForOffer, PROFILE_SUB } from '../lib/autolinks';
import { sendEmail } from '../lib/email';
import { abmStaleAlert } from '../lib/jobs';

describe('in-process scheduler', () => {
  it('hourly at :05 and daily from 07:00 Los Angeles', () => {
    // 2026-12-01 15:04Z = 07:04 PST -> daily due, hourly not yet (minute < 5)
    // (The nightly backup period is always present: see tests/backup-broadcast.test.ts.)
    const jobs = (d: string) => duePeriods(new Date(d)).filter((x) => x.kind !== 'nightly');
    expect(jobs('2026-12-01T15:04:00Z')).toEqual([{ kind: 'daily', period: '2026-12-01' }]);
    expect(jobs('2026-12-01T15:05:00Z')).toEqual([{ kind: 'hourly', period: '2026-12-01T07' }, { kind: 'daily', period: '2026-12-01' }]);
    expect(jobs('2026-12-01T14:30:00Z')).toEqual([{ kind: 'hourly', period: '2026-12-01T06' }]);
    expect(laParts(new Date('2026-07-01T14:05:00Z'))).toMatchObject({ date: '2026-07-01', hour: 7 }); // PDT
  });

  it('claims each period once, even with overlapping triggers', async () => {
    const results = await Promise.all([claim('hourly', 'test-p1'), claim('hourly', 'test-p1'), claim('hourly', 'test-p1')]);
    expect(results.filter(Boolean).length).toBe(1);
    expect(await claim('hourly', 'test-p1')).toBe(false);
    const a = await runJob('daily', 'test-day', 'scheduler');
    const b = await runJob('daily', 'test-day', 'cron');
    expect(a.ran).toBe(true);
    expect(a.error).toBeUndefined();
    expect(b.ran).toBe(false);
    const runs = await q(`select status, detail from sync_runs where kind='cron_daily' and detail->>'period'='test-day'`);
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('ok');
    const t1 = await tick(new Date('2030-01-01T18:10:00Z'));
    const t2 = await tick(new Date('2030-01-01T18:10:00Z'));
    expect((t1 as any).hourly.ran && (t1 as any).daily.ran).toBe(true);
    expect((t2 as any).hourly.ran || (t2 as any).daily.ran).toBe(false);
  });

  it('alerts once a day when the AdsByMoney report did not arrive', async () => {
    await makePartner();
    const morning = new Date('2031-03-03T18:00:00Z'); // 10:00 PST
    expect(await abmStaleAlert(morning)).toBe(1);
    expect(await abmStaleAlert(morning)).toBe(0);
    expect(await abmStaleAlert(new Date('2031-03-04T15:00:00Z'))).toBe(0); // 07:00, before 9am
  });
});

describe('automatic links', () => {
  it('every accessible offer gets a main link + Profile page sub-link, idempotently', async () => {
    const p = await makePartner();
    const visible = Number((await one(`select count(*)::int n from offers where visible and destination_url <> ''`))!.n);
    const links = await ensureDefaultLinks(p.id);
    expect(links.length).toBe(visible);
    expect(links[0].full).toContain(`/${p.slug}/`);
    await ensureDefaultLinks(p.id);
    const rows = await q(`select sub_slug from links where partner_id=$1`, [p.id]);
    expect(rows.length).toBe(visible * 2);
    expect(rows.filter((r: any) => r.sub_slug === 'profile-page').length).toBe(visible);
    expect(PROFILE_SUB).toBe('Profile page');
  });

  it('respects offer access', async () => {
    const o = await offer();
    const p = await makePartner();
    await q(`update partners set offer_access=$2 where id=$1`, [p.id, JSON.stringify([o.id])]);
    expect((await ensureDefaultLinks(p.id)).map((l) => l.offer)).toEqual([o.name]);
  });

  it('a newly enabled offer links every active partner with access', async () => {
    const p1 = await makePartner(), p2 = await makePartner({ status: 'paused' });
    const o = (await one(`insert into offers(slug, name, vertical, gross_payout_cents, destination_url, visible) values ('new-offer-x','New Offer','Banking',10000,'https://secure.example.com/pr/new',true) returning id`))!;
    const n = await ensureLinksForOffer(o.id);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(Number((await one(`select count(*)::int n from links where offer_id=$1 and partner_id=$2`, [o.id, p1.id]))!.n)).toBe(2);
    expect(Number((await one(`select count(*)::int n from links where offer_id=$1 and partner_id=$2`, [o.id, p2.id]))!.n)).toBe(0);
    await q(`update offers set visible=false where id=$1`, [o.id]);
    expect(await ensureLinksForOffer(o.id)).toBe(0);
  });

  it('welcome email carries the creator page and links from the company identity', async () => {
    const id = await sendEmail('welcome_links', 'w@example.com', { name: 'Maya', creator_page: 'https://noblevant.com/c/maya', links: '1. Business Registration: https://go.noblevant.com/maya/business-registration', count: '1' });
    const m = await one(`select subject, html from emails where id=$1`, [id]);
    expect(m!.subject).toContain('Maya');
    expect(m!.html).toContain('https://noblevant.com/c/maya');
    expect(m!.html).toContain('<b>Business Registration:</b>');
  });
});
