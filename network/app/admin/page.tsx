import { getSetting, cohortStatus } from '@/lib/settings';
import Link from '@/components/AppLink';
import { q } from '@/lib/db';
import { rangeFor, totals, leaderboard, offerPerformance, activity, syncHealth, isDemoMode, sourceBreakdown, rangeDays } from '@/lib/admin-data';
import { abmDays } from '@/lib/abm-sync';
import TrafficSources, { mergeSources } from '@/components/TrafficSources';
import { pct, epc, delta } from '@/components/ui';
import { fmt } from '@/lib/money';
import { demoAction } from './actions';
import { AdminHead, Panel, Kpi, Segmented, SplitBar, Avatar, TableWrap, EmptyState, StatusDot } from '@/components/admin/kit';
import { Icon } from '@/components/admin/icons';
import LiveFeed from '@/components/admin/LiveFeed';
import TrendChart, { type DayPoint } from '@/components/admin/TrendChart';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin' };
const RANGES = [['today', 'Today'], ['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year'], ['all', 'All time']];

/** Last 30 days per day in the report timezone: posted revenue/profit/conversions + live clicks, plus the owner's own
 * traffic from AdsByMoney (house clicks and estimated conversions per day, network_daily). */
async function daily(demo: boolean): Promise<DayPoint[]> {
  // One pass per table over a sargable 30-day window (index on ts / occurred_at), grouped by local day.
  // The previous version ran 4 correlated subqueries per day and called report_tz() per row (~0.8s).
  const rows = await q(`with tz as (select report_tz() as z),
      b as (select ((now() at time zone (select z from tz))::date - 29) as d0, (now() at time zone (select z from tz))::date as d1),
      w as (select (b.d0::timestamp at time zone (select z from tz)) as t0 from b),
      d as (select generate_series(b.d0, b.d1, interval '1 day')::date as day from b),
      c as (select (ts at time zone (select z from tz))::date as day, count(*)::int n
            from clicks where not is_bot and is_demo=$1 and ts >= (select t0 from w) group by 1),
      l as (select (occurred_at at time zone (select z from tz))::date as day,
              sum(gross_cents)::bigint gross, sum(platform_cents)::bigint profit,
              count(*) filter (where kind='commission' and not sync_adj)::int conv
            from posted_ledger where is_demo=$1 and status <> 'reversed' and occurred_at >= (select t0 from w) group by 1),
      -- House revenue (no partner, so no ledger row) counts in full toward gross and profit, same as totals().
      h as (select (occurred_at at time zone (select z from tz))::date as day, sum(gross_cents)::bigint g
            from conversions where partner_id is null and is_demo=$1 and status <> 'reversed'
              and occurred_at >= (select t0 from w) and occurred_at < posted_cutoff() group by 1),
      n as (select day, sum(clicks)::int clicks, sum(est_conversions)::int conv from network_daily
            where not $1 and day >= (select d0 from b) and (day::timestamp at time zone (select z from tz)) < posted_cutoff() group by 1)
    select to_char(d.day, 'YYYY-MM-DD') as day, (coalesce(c.n,0)+coalesce(n.clicks,0))::int clicks,
      (coalesce(l.gross,0)+coalesce(h.g,0))::int gross,
      (coalesce(l.profit,0)+coalesce(h.g,0))::int profit, (coalesce(l.conv,0)+coalesce(n.conv,0))::int conversions
    from d left join c on c.day=d.day left join l on l.day=d.day left join h on h.day=d.day left join n on n.day=d.day order by d.day`, [demo]);
  return rows.map((r: any) => ({ day: r.day, gross: r.gross, profit: r.profit, clicks: r.clicks, conversions: r.conversions }));
}

export default async function AdminHome({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const nextDay = (await getSetting<string>('revenue_posting')) !== 'instant';
  const sp = await searchParams;
  const demoOnly = await isDemoMode();
  const demo = sp.view === 'demo' || (sp.view !== 'real' && demoOnly);
  const r = rangeFor(sp.range ?? 'month', sp.from, sp.to);
  const [t, lb, offers, feed, health, cohort, srcRows, series, days, span] = await Promise.all([
    totals(r, demo), leaderboard(r, demo), offerPerformance(r, demo), activity(demo), syncHealth(), cohortStatus(), sourceBreakdown(r, demo), daily(demo),
    abmDays(1).catch(() => [] as any[]), rangeDays(r, demo),
  ]);
  const c = t.cur, p = t.prev;
  // "All time" has no previous period, so a % change would always read +100%.
  const noPrev = r.key === 'all';
  const d = (a: number, b: number) => (noPrev ? undefined : delta(a, b));
  // Keep custom dates when switching Real/Demo, otherwise the page falls back to Month.
  const keep: Record<string, string> = r.fromDay && r.toDay ? { from: r.fromDay, to: r.toDay } : {};
  const qs = (o: Record<string, string>) => '?' + new URLSearchParams({ ...(sp.view ? { view: sp.view } : {}), ...o });
  // "2026-11-30" -> "Nov 30" (the report day, already a calendar date).
  const shortDay = (d: string | Date) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d instanceof Date ? d.toISOString() : String(d)); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }) : String(d); };
  const spark = (k: keyof DayPoint) => series.map((d) => Number(d[k]));
  const lastDay: any = days[0];
  const topOffers = offers.filter((o: any) => o.gross > 0 || o.clicks > 0).sort((a: any, b: any) => b.gross - a.gross || b.clicks - a.clicks).slice(0, 6);
  const topMax = Math.max(1, ...topOffers.map((o: any) => o.gross));
  const feedInit = feed.map((f: any) => ({ kind: f.kind, at: new Date(f.at).toISOString(), partner: f.partner, offer: f.offer, detail: f.detail, amount: f.amount == null ? null : Number(f.amount) }));

  return (
    <>
      <AdminHead eyebrow={demo ? 'Demo view' : 'Command center'} title="Overview"
        sub={<>{nextDay ? "Clicks are live. Today's earnings post tomorrow, matched to the network's report." : 'Clicks and earnings are live.'} Cohort <b className="text-fg">{cohort.filled} of {cohort.cap}</b> spots filled.</>}
        right={<>
          <Segmented current={r.key} items={RANGES.map(([k, l]) => ({ key: k, label: l, href: qs({ range: k }) }))} />
          <form className="flex w-full min-w-0 items-end gap-2 sm:w-auto" action="">
            <input type="hidden" name="range" value="custom" />{sp.view && <input type="hidden" name="view" value={sp.view} />}
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted sm:w-[9.5rem] sm:flex-none">From
              <input type="date" name="from" required autoComplete="off" className="input !min-h-[38px] min-w-0 appearance-none !px-2.5 text-[16px] normal-case tracking-normal sm:text-sm [&::-webkit-date-and-time-value]:text-left" defaultValue={span.from} /></label>
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted sm:w-[9.5rem] sm:flex-none">To
              <input type="date" name="to" required autoComplete="off" className="input !min-h-[38px] min-w-0 appearance-none !px-2.5 text-[16px] normal-case tracking-normal sm:text-sm [&::-webkit-date-and-time-value]:text-left" defaultValue={span.to} /></label>
            <button className="btn-ghost btn-sm !min-h-[38px] shrink-0">Go</button>
          </form>
        </>} />

      <div className="mb-6 flex flex-wrap items-center gap-2 text-[13px]">
        <Segmented current={demo ? 'demo' : 'real'} items={[{ key: 'real', label: 'Real data', href: qs({ view: 'real', range: r.key, ...keep }) }, { key: 'demo', label: 'Demo data', href: qs({ view: 'demo', range: r.key, ...keep }) }]} />
        {demo && <>
          <form action={demoAction}><input type="hidden" name="op" value="seed" /><button className="chip !py-1.5 hover:border-uv">Reseed<span className="hidden sm:inline"> demo</span></button></form>
          <form action={demoAction}><input type="hidden" name="op" value="wipe" /><button className="chip !py-1.5 hover:border-bad">Wipe<span className="hidden sm:inline"> demo</span></button></form>
        </>}
        {/* Sync status: one line on desktop; on phones it gets its own full-width row with the last-sync time underneath. */}
        <Link href="/admin/sync" className="chip w-full !items-start gap-2 whitespace-normal !rounded-2xl !py-1.5 sm:ml-auto sm:w-auto sm:!items-center sm:!rounded-full sm:!py-1">
          <span className="mt-[5px] sm:mt-0"><StatusDot tone={lastDay ? (lastDay.matched ? 'good' : 'bad') : 'idle'} /></span>
          <span className="flex min-w-0 flex-col sm:flex-row sm:gap-1">
            <span>{lastDay ? (lastDay.matched ? `Matched to the cent · ${shortDay(lastDay.day)}` : `Gap ${fmt(lastDay.theirs_gross_cents - lastDay.ours_gross_cents)} · ${shortDay(lastDay.day)}`) : 'Waiting for first AdsByMoney sync'}</span>
            <span className="font-normal text-muted"><span className="hidden sm:inline">· </span>last sync {health?.last_sync ? new Date(health.last_sync).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' PT' : 'never'}</span>
          </span>
        </Link>
        {health && health.open_flags > 0 && <Link href="/admin/sync" className="chip bg-peach/70"><Icon name="alert" size={13} />{health.open_flags} open {health.open_flags === 1 ? 'flag' : 'flags'}</Link>}
        {health && health.failed_7d > 0 && <Link href="/admin/sync#failed" className="chip bg-peach/70"><Icon name="alert" size={13} />{health.failed_7d} failed {health.failed_7d === 1 ? 'job' : 'jobs'}</Link>}
      </div>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi feature label="Your profit" value={c.profit} money delta={d(c.profit, p.profit)} hint={`${pct(c.profit, c.gross)} of gross`} spark={spark('profit')} />
        <Kpi label="Gross revenue" value={c.gross} money delta={d(c.gross, p.gross)} hint={`EPC ${epc(c.gross, c.clicks)}`} spark={spark('gross')} />
        <Kpi label="Clicks" value={c.clicks} delta={d(c.clicks, p.clicks)} hint={c.network_clicks > 0 ? `${c.network_clicks.toLocaleString('en-US')} from AdsByMoney` : `${c.uniques.toLocaleString('en-US')} unique`} spark={spark('clicks')} />
        <Kpi label={c.est_conversions > 0 ? 'Conversions (est.)' : 'Conversions'} value={c.conversions} delta={d(c.conversions, p.conversions)} hint={c.est_conversions > 0 ? `CVR ${pct(c.conversions, c.clicks)} · ${c.est_conversions.toLocaleString('en-US')} est.` : `CVR ${pct(c.conversions, c.clicks)}`} spark={spark('conversions')} />
        <Kpi label="Partner earnings" value={c.partner_net} money delta={d(c.partner_net, p.partner_net)} />
        <Kpi label="Owed to partners" value={t.owed.owed} money hint={`${fmt(t.owed.pending)} still pending`} />
        <Kpi label="Unique clicks" value={c.uniques} delta={d(c.uniques, p.uniques)} hint={c.network_clicks > 0 ? 'On creator links' : undefined} />
        <Kpi label="EPC" value={epc(c.gross, c.clicks)} hint={noPrev ? 'Revenue per click, all traffic' : `previous ${epc(p.gross, p.clicks)}`} />
      </section>

      <section className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel className="xl:col-span-2" eyebrow="Last 30 days" title="Performance by day"><TrendChart data={series} /></Panel>
        <Panel eyebrow={r.label} title="Profit split">
          <div className="num text-[30px] font-semibold tracking-[-0.03em]">{fmt(c.gross)}<span className="ml-2 text-[13px] font-normal text-muted">gross</span></div>
          <div className="mt-4"><SplitBar parts={[{ label: 'Your share', value: c.profit, className: 'bg-uv' }, { label: 'Partner share', value: c.partner_net, className: 'bg-iris' }]} /></div>
          <div className="mt-5 space-y-1.5 border-t border-line/10 pt-4 text-[13px]">
            <div className="flex justify-between"><span className="text-muted">From 30% partners</span><span className="num">{fmt(c.profit_30)}</span></div>
            <div className="flex justify-between"><span className="text-muted">From 25% partners</span><span className="num">{fmt(c.profit_25)}</span></div>
            {c.profit_other !== 0 && <div className="flex justify-between"><span className="text-muted">Custom rates</span><span className="num">{fmt(c.profit_other)}</span></div>}
            {c.house_gross !== 0 && <div className="flex justify-between"><span className="text-muted">House traffic (no partner)</span><span className="num">{fmt(c.house_gross)}</span></div>}
          </div>
        </Panel>
      </section>

      <section className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel className="xl:col-span-2" eyebrow={r.label} title="Leaderboard" action={<Link href="/admin/partners" className="text-[13px] font-medium text-uv">All partners</Link>}>
          {lb.length ? <TableWrap><table className="table"><thead><tr><th className="w-8">#</th><th>Partner</th><th className="text-right">Clicks</th><th className="hidden text-right sm:table-cell">Conv.</th><th className="hidden text-right sm:table-cell">EPC</th><th className="text-right">Net</th><th className="hidden text-right sm:table-cell">Growth</th></tr></thead>
            <tbody>{lb.slice(0, 10).map((x: any, i: number) => { const g = noPrev ? null : delta(x.net, x.prev_net); return (
              <tr key={x.id}>
                <td className="num text-muted">{i + 1}</td>
                <td><Link href={`/admin/partners/${x.id}`} className="flex items-center gap-3 hover:text-uv"><Avatar name={x.display_name} partnerId={x.id} size={30} /><span><span className="font-medium">{x.display_name}</span><span className="hidden text-[11.5px] text-muted sm:block">{x.tier} · {x.cut_bps / 100}% cut</span></span></Link></td>
                <td className="num text-right">{Number(x.clicks).toLocaleString('en-US')}</td><td className="num hidden text-right sm:table-cell">{x.conversions}</td><td className="num hidden text-right sm:table-cell">{epc(x.net, x.clicks)}</td>
                <td className="num text-right font-semibold">{fmt(x.net)}</td>
                <td className={`num hidden text-right sm:table-cell ${g && g > 0 ? 'text-good' : g && g < 0 ? 'text-bad' : 'text-muted'}`}>{g == null ? '—' : `${g > 0 ? '+' : ''}${g.toFixed(0)}%`}</td>
              </tr>); })}</tbody></table></TableWrap>
            : <EmptyState icon="partners" title="No partners yet" body="Approve your first creator from Applications, or send an invite." action={<Link href="/admin/applications" className="btn-dark btn-sm">Open applications</Link>} />}
        </Panel>
        <Panel title="Live activity" eyebrow="Clicks and posted conversions"><LiveFeed initial={feedInit} demo={demo} /></Panel>
      </section>

      <section className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel eyebrow={r.label} title="Top offers">
          {topOffers.length ? <ul className="space-y-3.5">{topOffers.map((o: any) => (
            <li key={o.id}>
              <div className="flex items-baseline justify-between gap-3 text-[13.5px]"><span className="truncate font-medium">{o.name}</span><span className="num font-semibold">{fmt(o.gross)}</span></div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line/5"><div className="h-full rounded-full bg-gradient-to-r from-uv to-[#8B6BFF] transition-[width] duration-700" style={{ width: `${Math.max(2, (o.gross / topMax) * 100)}%` }} /></div>
              <div className="mt-1 text-[11.5px] text-muted">{Number(o.clicks).toLocaleString('en-US')} clicks · {o.conversions.toLocaleString('en-US')}{o.est_conversions > 0 ? ' est.' : ''} conv. · EPC {epc(o.gross, o.clicks)}{o.top_partner ? ` · top: ${o.top_partner}` : ''}</div>
            </li>))}</ul>
            : <EmptyState icon="offers" title="No offer activity in this range" />}
        </Panel>
        <div className="min-w-0 overflow-x-auto xl:col-span-2"><TrafficSources rows={mergeSources(srcRows.map((x: any) => ({ key: x.k, clicks: x.clicks, uniques: x.uniques, conversions: x.conv, value: x.gross })))} valueLabel="Gross" title={`Traffic sources · ${r.label}`} /></div>
      </section>

      <Panel className="mt-5" eyebrow={r.label} title="All offers" pad>
        <TableWrap><table className="table"><thead><tr><th>Offer</th><th className="text-right">Clicks</th><th className="text-right">Conv.</th><th className="text-right">CVR</th><th className="text-right">EPC</th><th className="text-right">Gross</th><th>Top partner</th></tr></thead>
          <tbody>{offers.filter((o: any) => o.visible || o.clicks || o.gross).map((o: any) => <tr key={o.id}><td className="font-medium">{o.name}</td><td className="num text-right">{Number(o.clicks).toLocaleString('en-US')}</td><td className="num text-right">{o.conversions.toLocaleString('en-US')}{o.est_conversions > 0 && <span className="ml-1 text-[11px] text-muted">est.</span>}</td><td className="num text-right">{pct(o.conversions, o.clicks)}</td><td className="num text-right">{epc(o.gross, o.clicks)}</td><td className="num text-right">{fmt(o.gross)}</td><td className="text-muted">{o.top_partner ?? '—'}</td></tr>)}</tbody></table></TableWrap>
        {(c.est_conversions > 0 || offers.some((o: any) => o.network_clicks > 0)) && <p className="mt-3 text-[12px] leading-relaxed text-muted">Includes your own traffic from AdsByMoney. AdsByMoney reports clicks and earnings but not sales, so those conversions are estimated (earnings ÷ the offer&rsquo;s payout) and marked est.</p>}
      </Panel>
    </>
  );
}
