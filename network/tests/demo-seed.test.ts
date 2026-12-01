import './helpers';
import { describe, expect, it } from 'vitest';
import { q, one } from '../lib/db';
import { seedDemo, wipeDemo, companyKey } from '../lib/demo';
import { rangeFor, totals, leaderboard, offerPerformance } from '../lib/admin-data';
import { networkInsights } from '../lib/insights';
import { partnerOverview } from '../lib/partner-data';
import { setPosting } from './helpers';

const offerSettings = () => q(`select slug, visible, featured, destination_mode, link_safe, destination_url, redirect_to_offer_id from offers order by slug`);

describe('demo seed', () => {
  it('fills every dashboard even when no offer is link-ready, and never touches real offers', async () => {
    await setPosting('next_day');
    // Worst case: a fresh install without tracking links (every offer hidden / not link-ready).
    const saved = await q(`select id, visible from offers`);
    await q(`update offers set visible = false`);
    const before = await offerSettings();

    const r = await seedDemo();
    expect(r.partners).toBe(8);
    expect(r.clicks).toBeGreaterThan(1000);
    expect(r.conversions).toBeGreaterThan(50);
    expect(await offerSettings()).toEqual(before);

    const jordan = (await one(`select id from partners where slug='demo-jordan' and is_demo`))!;
    const c = (await one<{ n: number }>(`select count(*)::int n from clicks where partner_id=$1 and is_demo`, [jordan.id]))!;
    expect(c.n).toBeGreaterThan(0);
    const net = (await one<{ v: number }>(`select coalesce(sum(net_cents),0)::int v from posted_ledger where partner_id=$1 and is_demo and status <> 'reversed'`, [jordan.id]))!;
    expect(net.v).toBeGreaterThan(0);
    // Every demo creator has posted earnings.
    const zero = await q(`select p.slug from partners p where p.is_demo and not exists
      (select 1 from posted_ledger l where l.partner_id=p.id and l.status <> 'reversed' and l.net_cents > 0)`);
    expect(zero).toEqual([]);

    // Spread: sources, devices, countries, hours, many offers incl. ZenBusiness and comparison company keys.
    const spread = (await one<any>(`select count(distinct source)::int src, count(distinct device)::int dev, count(distinct country)::int geo,
        count(distinct extract(hour from ts at time zone report_tz()))::int hrs, count(distinct offer_id)::int offers,
        count(*) filter (where utm ? 'co')::int co from clicks where is_demo`))!;
    expect(spread.src).toBeGreaterThanOrEqual(6);
    expect(spread.dev).toBeGreaterThanOrEqual(2);
    expect(spread.geo).toBeGreaterThanOrEqual(3);
    expect(spread.hrs).toBeGreaterThanOrEqual(18);
    expect(spread.offers).toBeGreaterThanOrEqual(6);
    expect(spread.co).toBeGreaterThan(0);
    const zen = (await one<{ n: number }>(`select count(*)::int n from clicks c join offers o on o.id=c.offer_id where o.slug='zenbusiness' and c.is_demo`))!;
    expect(zen.n).toBeGreaterThan(0);
    const keys = (await q(`select distinct utm->>'co' k from clicks where is_demo and utm ? 'co'`)).map((x) => x.k);
    const known = new Set((await q(`select company from offer_companies`)).map((x) => companyKey(x.company)));
    expect(keys.every((k) => known.has(k))).toBe(true);
    // House revenue (no creator) without fraud flags.
    const house = (await one<{ v: number }>(`select coalesce(sum(gross_cents),0)::int v from conversions where is_demo and partner_id is null and status <> 'reversed' and occurred_at < posted_cutoff()`))!;
    expect(house.v).toBeGreaterThan(0);
    const flags = (await one<{ n: number }>(`select count(*)::int n from fraud_flags f join conversions c on c.id=f.conversion_id where c.is_demo and c.partner_id is null`))!;
    expect(flags.n).toBe(0);
    // No future timestamps.
    expect((await one<{ n: number }>(`select count(*)::int n from clicks where is_demo and ts > now()`))!.n).toBe(0);

    // Dashboards in Demo view.
    const range = rangeFor('quarter');
    const t = await totals(range, true);
    expect(t.cur.clicks).toBeGreaterThan(0);
    expect(t.cur.gross).toBeGreaterThan(0);
    expect((await leaderboard(range, true)).length).toBe(8);
    expect((await offerPerformance(range, true)).some((o: any) => Number(o.clicks) > 0)).toBe(true);
    const ins = await networkInsights('quarter', true);
    expect(ins.totals.clicks).toBeGreaterThan(0);
    expect(ins.totals.gross).toBeGreaterThan(0);
    expect(ins.totals.house).toBeGreaterThan(0);
    // Real view stays clean.
    expect((await networkInsights('quarter', false)).totals.clicks).toBe(0);
    const ov = await partnerOverview(jordan.id);
    expect(ov.earn.lifetime).toBeGreaterThan(0);

    await wipeDemo();
    expect((await one<{ n: number }>(`select count(*)::int n from conversions where is_demo`))!.n).toBe(0);
    expect((await one<{ n: number }>(`select count(*)::int n from clicks where is_demo`))!.n).toBe(0);
    for (const s of saved) await q(`update offers set visible=$2 where id=$1`, [s.id, s.visible]);
    await setPosting('instant');
  }, 180000);
});
