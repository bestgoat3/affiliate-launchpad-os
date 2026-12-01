import { q, one } from './db';

export type Range = { key: string; label: string; from: string; to: string; prevFrom: string; prevTo: string; fromDay?: string; toDay?: string };

/** True only for a real calendar day in YYYY-MM-DD form (rejects 2026-02-31, which Date.parse accepts). */
export const realDay = (d?: string): d is string => {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(d + 'T00:00:00Z');
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};

/** Local wall-clock (timestamp without tz) in the report timezone -> timestamptz. */
const atTz = (local: string) => `((${local}) at time zone report_tz())`;
const localNow = `(now() at time zone report_tz())`;

/**
 * Date ranges as SQL timestamptz expressions. Every boundary is midnight in settings.report_timezone
 * (America/Los_Angeles by default), never UTC, so "today" / a custom day equals the network's daily report.
 * Interval arithmetic happens on local wall-clock time, so DST days are 23/25 hours as they should be.
 */
export function rangeFor(key: string, from?: string, to?: string): Range {
  const R: Record<string, [string, string]> = {
    today: [`date_trunc('day', ${localNow})`, `interval '1 day'`], week: [`date_trunc('week', ${localNow})`, `interval '1 week'`],
    month: [`date_trunc('month', ${localNow})`, `interval '1 month'`], quarter: [`date_trunc('quarter', ${localNow})`, `interval '3 months'`],
    year: [`date_trunc('year', ${localNow})`, `interval '1 year'`],
  };
  if (key === 'custom' && realDay(from) && realDay(to)) {
    if (from > to) [from, to] = [to, from];
    const day = (d: string) => atTz(`(${d})::timestamp`);
    return { key, label: `${from} to ${to}`, fromDay: from, toDay: to, from: day(`'${from}'::date`), to: day(`'${to}'::date + 1`),
      prevFrom: day(`'${from}'::date - ('${to}'::date - '${from}'::date + 1)`), prevTo: day(`'${from}'::date`) };
  }
  if (key === 'all') return { key, label: 'All time', from: `'2000-01-01'::timestamptz`, to: `now() + interval '1 day'`, prevFrom: `'2000-01-01'::timestamptz`, prevTo: `'2000-01-01'::timestamptz` };
  const [start, len] = R[key] ?? R.month;
  return { key: R[key] ? key : 'month', label: R[key] ? key : 'month', from: atTz(start), to: `now() + interval '1 day'`, prevFrom: atTz(`${start} - ${len}`), prevTo: atTz(`${localNow} - ${len}`) };
}

/** First and last local day (YYYY-MM-DD, report timezone) the range covers, for prefilling the custom date inputs. */
export async function rangeDays(r: Range, demo: boolean): Promise<{ from: string; to: string }> {
  if (r.fromDay && r.toDay) return { from: r.fromDay, to: r.toDay };
  const start = r.key === 'all' ? `coalesce((select min(ts) from clicks where is_demo=$1 and not is_bot), now())` : r.from;
  const row = await one(`select to_char((${start} at time zone report_tz())::date, 'YYYY-MM-DD') f, to_char(${localNow}::date, 'YYYY-MM-DD') t`, r.key === 'all' ? [demo] : []);
  return { from: row?.f, to: row?.t };
}

export async function totals(r: Range, demo: boolean) {
  const block = async (from: string, to: string) => (await one(`select
      (select count(*)::int from clicks where not is_bot and is_demo=$1 and ts >= ${from} and ts < ${to}) clicks,
      (select count(*)::int from clicks where not is_bot and is_unique and is_demo=$1 and ts >= ${from} and ts < ${to}) uniques,
      count(*) filter (where kind='commission' and not sync_adj and status <> 'reversed')::int conversions,
      coalesce(sum(gross_cents) filter (where status <> 'reversed'),0)::int gross,
      coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::int partner_net,
      coalesce(sum(platform_cents) filter (where status <> 'reversed'),0)::int profit,
      coalesce(sum(platform_cents) filter (where status <> 'reversed' and cut_bps=2500),0)::int profit_25,
      coalesce(sum(platform_cents) filter (where status <> 'reversed' and cut_bps=3000),0)::int profit_30,
      coalesce(sum(platform_cents) filter (where status <> 'reversed' and cut_bps not in (2500,3000)),0)::int profit_other,
      coalesce(sum(net_cents) filter (where status <> 'reversed' and cut_bps=2500),0)::int net_25,
      coalesce(sum(net_cents) filter (where status <> 'reversed' and cut_bps=3000),0)::int net_30,
      (select coalesce(sum(gross_cents),0)::int from conversions where partner_id is null and is_demo=$1 and status <> 'reversed'
        and occurred_at >= ${from} and occurred_at < ${to} and occurred_at < posted_cutoff()) house_gross
    from posted_ledger where is_demo=$1 and occurred_at >= ${from} and occurred_at < ${to}`, [demo]))!;
  // House revenue = the owner's own traffic (no partner): counts toward gross and profit so admin totals equal the network's report.
  const withHouse = (b: any) => ({ ...b, gross: b.gross + b.house_gross, profit: b.profit + b.house_gross });
  const [cur, prev] = (await Promise.all([block(r.from, r.to), block(r.prevFrom, r.prevTo)])).map(withHouse);
  const owed = (await one(`select coalesce(sum(net_cents) filter (where status='approved' and payout_id is null),0)::int owed,
      coalesce(sum(net_cents) filter (where status='pending'),0)::int pending from posted_ledger where is_demo=$1`, [demo]))!;
  return { cur, prev, owed };
}

export async function leaderboard(r: Range, demo: boolean) {
  return q(`select p.id, p.display_name, p.slug, p.tier, p.cut_bps, p.status,
      coalesce(sum(l.net_cents) filter (where l.status <> 'reversed'),0)::int net,
      coalesce(sum(l.platform_cents) filter (where l.status <> 'reversed'),0)::int profit,
      count(l.id) filter (where l.kind='commission' and not l.sync_adj and l.status <> 'reversed')::int conversions,
      (select count(*)::int from clicks c where c.partner_id=p.id and not c.is_bot and c.ts >= ${r.from} and c.ts < ${r.to}) clicks,
      (select coalesce(sum(net_cents),0)::int from posted_ledger x where x.partner_id=p.id and x.status <> 'reversed' and x.occurred_at >= ${r.prevFrom} and x.occurred_at < ${r.prevTo}) prev_net
    from partners p left join posted_ledger l on l.partner_id=p.id and l.occurred_at >= ${r.from} and l.occurred_at < ${r.to}
    where p.is_demo=$1 and p.status <> 'removed' group by p.id order by net desc limit 50`, [demo]);
}

export async function offerPerformance(r: Range, demo: boolean) {
  return q(`select o.id, o.name, o.slug, o.visible,
      (select count(*)::int from clicks c where c.offer_id=o.id and not c.is_bot and c.is_demo=$1 and c.ts >= ${r.from} and c.ts < ${r.to}) clicks,
      count(l.id) filter (where l.kind='commission' and not l.sync_adj and l.status <> 'reversed')::int conversions,
      coalesce(sum(l.gross_cents) filter (where l.status <> 'reversed'),0)::int gross,
      coalesce(sum(l.platform_cents) filter (where l.status <> 'reversed'),0)::int profit,
      (select p.display_name from posted_ledger x join partners p on p.id=x.partner_id where x.offer_id=o.id and x.is_demo=$1 and x.status <> 'reversed' and x.occurred_at >= ${r.from} and x.occurred_at < ${r.to}
        group by p.display_name order by sum(x.gross_cents) desc limit 1) top_partner
    from offers o left join posted_ledger l on l.offer_id=o.id and l.is_demo=$1 and l.occurred_at >= ${r.from} and l.occurred_at < ${r.to}
    group by o.id order by gross desc, clicks desc`, [demo]);
}

export async function activity(demo: boolean, limit = 25) {
  return q(`(select 'click' kind, c.ts at, p.display_name partner, o.name offer, coalesce(c.source, c.utm->>'source','direct') || ' · ' || coalesce(c.device,'') || ' · ' || coalesce(c.country,'') detail, null::int amount
      from clicks c join partners p on p.id=c.partner_id join offers o on o.id=c.offer_id where c.is_demo=$1 order by c.ts desc limit $2)
    union all
    (select 'conversion', l.occurred_at, p.display_name, o.name, l.status, l.gross_cents from posted_ledger l join partners p on p.id=l.partner_id left join offers o on o.id=l.offer_id
      where l.kind='commission' and not l.sync_adj and l.is_demo=$1 order by l.occurred_at desc limit $2)
    order by at desc limit $2`, [demo, limit]);
}

export async function syncHealth() {
  return one(`select
    (select max(finished_at) from sync_runs where status in ('ok','partial') and kind in ('postback','csv_import','abm_day_sync')) last_sync,
    (select count(*)::int from sync_runs where status='failed' and started_at > now() - interval '7 days') failed_7d,
    (select count(*)::int from fraud_flags where status='open') open_flags,
    (select count(*)::int from fraud_flags where status='open' and kind='unattributed') unattributed,
    (select row_to_json(r) from (select * from reconciliations order by created_at desc limit 1) r) last_recon`);
}

export async function isDemoMode(): Promise<boolean> {
  const real = await one(`select count(*)::int n from partners where not is_demo`);
  const demo = await one(`select count(*)::int n from partners where is_demo`);
  return (real?.n ?? 0) === 0 && (demo?.n ?? 0) > 0;
}

export async function sourceBreakdown(r: Range, demo: boolean) {
  return q(`select coalesce(c.source, c.utm->>'source','direct') k, count(c.id)::int clicks, count(c.id) filter (where c.is_unique)::int uniques,
      count(l.id) filter (where not l.sync_adj)::int conv, coalesce(sum(l.gross_cents),0)::int gross
    from clicks c left join posted_ledger l on l.click_id=c.id and l.kind='commission' and l.status <> 'reversed'
    where not c.is_bot and c.is_demo=$1 and c.ts >= ${r.from} and c.ts < ${r.to} group by 1`, [demo]);
}
