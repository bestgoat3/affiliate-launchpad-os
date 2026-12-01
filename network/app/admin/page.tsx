import { getSetting } from '@/lib/settings';
import Link from 'next/link';
import { rangeFor, totals, leaderboard, offerPerformance, activity, syncHealth, isDemoMode, sourceBreakdown } from '@/lib/admin-data';
import TrafficSources, { mergeSources } from '@/components/TrafficSources';
import { cohortStatus } from '@/lib/settings';
import { Stat, PageHead, Pill, Empty, pct, epc, delta } from '@/components/ui';
import { fmt } from '@/lib/money';
import { demoAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin' };
const RANGES = [['today', 'Today'], ['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year'], ['all', 'All time']];

export default async function AdminHome({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const nextDay = (await getSetting<string>('revenue_posting')) !== 'instant';
  const sp = await searchParams;
  const demoOnly = await isDemoMode();
  const demo = sp.view === 'demo' || (sp.view !== 'real' && demoOnly);
  const r = rangeFor(sp.range ?? 'month', sp.from, sp.to);
  const [t, lb, offers, feed, health, cohort, srcRows] = await Promise.all([totals(r, demo), leaderboard(r, demo), offerPerformance(r, demo), activity(demo), syncHealth(), cohortStatus(), sourceBreakdown(r, demo)]);
  const c = t.cur, p = t.prev;
  const qs = (o: Record<string, string>) => '?' + new URLSearchParams({ ...(sp.view ? { view: sp.view } : {}), ...o });
  return (
    <>
      <PageHead title="Overview" sub={`${demo ? 'Demo data. ' : ''}${nextDay ? "Clicks are live. Today's earnings post tomorrow, matched to the network's report. " : ''}Last sync: ${health?.last_sync ? new Date(health.last_sync).toLocaleString('en-US') : 'never'} · Cohort ${cohort.filled} of ${cohort.cap} spots filled`}
        right={<div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-full border border-line/10 bg-card/60 p-1">{RANGES.map(([k, l]) => <Link key={k} href={qs({ range: k })} className={`rounded-full px-3 py-1 text-sm ${r.key === k ? 'bg-ink text-pearl' : 'text-muted'}`}>{l}</Link>)}</div>
          <form className="flex items-center gap-1" action=""><input type="hidden" name="range" value="custom" />{sp.view && <input type="hidden" name="view" value={sp.view} />}<input type="date" name="from" className="input !min-h-[34px] w-36 text-sm" defaultValue={sp.from} aria-label="From" /><input type="date" name="to" className="input !min-h-[34px] w-36 text-sm" defaultValue={sp.to} aria-label="To" /><button className="btn-ghost btn-sm">Go</button></form>
        </div>} />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Link href={qs({ view: 'real', range: r.key })} className={`chip ${!demo ? 'bg-ink text-pearl' : ''}`}>Real data</Link>
        <Link href={qs({ view: 'demo', range: r.key })} className={`chip ${demo ? 'bg-ink text-pearl' : ''}`}>Demo data</Link>
        <form action={demoAction}><input type="hidden" name="op" value="seed" /><button className="chip hover:border-uv">Reseed demo</button></form>
        <form action={demoAction}><input type="hidden" name="op" value="wipe" /><button className="chip hover:border-bad">Wipe demo</button></form>
        {health && (health.open_flags > 0 || health.failed_7d > 0) && <Link href="/admin/sync" className="chip bg-peach/70">{health.open_flags} open flags · {health.failed_7d} failed jobs</Link>}
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Gross revenue" value={c.gross} money delta={delta(c.gross, p.gross)} />
        <Stat label="Your profit" value={c.profit} money delta={delta(c.profit, p.profit)} />
        <Stat label="Partner earnings" value={c.partner_net} money delta={delta(c.partner_net, p.partner_net)} />
        <Stat label="Owed to partners" value={t.owed.owed} money hint={`${fmt(t.owed.pending)} still pending`} />
        <Stat label="Clicks" value={c.clicks} delta={delta(c.clicks, p.clicks)} />
        <Stat label="Unique clicks" value={c.uniques} delta={delta(c.uniques, p.uniques)} />
        <Stat label="Conversions" value={c.conversions} delta={delta(c.conversions, p.conversions)} hint={`CVR ${pct(c.conversions, c.clicks)}`} />
        <Stat label="EPC (gross)" value={epc(c.gross, c.clicks)} hint={`prev ${epc(p.gross, p.clicks)}`} />
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="card">
          <div className="label">Profit split</div>
          <table className="table mt-3"><tbody>
            <tr><td>Gross</td><td className="num text-right">{fmt(c.gross)}</td></tr>
            <tr><td>Partner share</td><td className="num text-right">{fmt(c.partner_net)}</td></tr>
            <tr><td className="font-semibold">Your share</td><td className="num text-right font-semibold">{fmt(c.profit)}</td></tr>
            <tr><td className="text-muted">From 30% partners</td><td className="num text-right">{fmt(c.profit_30)}</td></tr>
            <tr><td className="text-muted">From 25% partners</td><td className="num text-right">{fmt(c.profit_25)}</td></tr>
            {c.profit_other !== 0 && <tr><td className="text-muted">Custom rates</td><td className="num text-right">{fmt(c.profit_other)}</td></tr>}
          </tbody></table>
        </div>
        <div className="card lg:col-span-2 overflow-x-auto">
          <div className="label">Leaderboard</div>
          {lb.length ? <table className="table mt-3"><thead><tr><th>Partner</th><th>Tier</th><th className="text-right">Clicks</th><th className="text-right">Conv.</th><th className="text-right">EPC</th><th className="text-right">Net</th><th className="text-right">Growth</th></tr></thead>
            <tbody>{lb.slice(0, 10).map((x: any) => { const g = delta(x.net, x.prev_net); return <tr key={x.id}><td><Link className="hover:text-uv" href={`/admin/partners/${x.id}`}>{x.display_name}</Link> <span className="text-xs text-muted">{x.cut_bps / 100}%</span></td><td>{x.tier}</td><td className="num text-right">{x.clicks}</td><td className="num text-right">{x.conversions}</td><td className="num text-right">{epc(x.net, x.clicks)}</td><td className="num text-right font-semibold">{fmt(x.net)}</td><td className={`num text-right ${g && g > 0 ? 'text-good' : g && g < 0 ? 'text-bad' : ''}`}>{g == null ? '—' : `${g > 0 ? '+' : ''}${g.toFixed(0)}%`}</td></tr>; })}</tbody></table>
            : <Empty title="No partners yet" body="Approve your first creator from Applications." />}
        </div>
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2 overflow-x-auto">
          <div className="label">Offers</div>
          <table className="table mt-3"><thead><tr><th>Offer</th><th className="text-right">Clicks</th><th className="text-right">Conv.</th><th className="text-right">CVR</th><th className="text-right">EPC</th><th className="text-right">Gross</th><th>Top partner</th></tr></thead>
            <tbody>{offers.filter((o: any) => o.visible || o.clicks).map((o: any) => <tr key={o.id}><td>{o.name}</td><td className="num text-right">{o.clicks}</td><td className="num text-right">{o.conversions}</td><td className="num text-right">{pct(o.conversions, o.clicks)}</td><td className="num text-right">{epc(o.gross, o.clicks)}</td><td className="num text-right">{fmt(o.gross)}</td><td className="text-muted">{o.top_partner ?? '—'}</td></tr>)}</tbody></table>
        </div>
        <div className="card">
          <div className="label">Live activity</div>
          {feed.length ? <ul className="mt-3 space-y-2.5">{feed.map((f: any, i: number) => (
            <li key={i} className="flex items-start justify-between gap-2 text-sm">
              <div><div><Pill tone={f.kind === 'conversion' ? 'good' : 'neutral'}>{f.kind}</Pill> <span className="font-medium">{f.partner}</span></div><div className="text-xs text-muted">{f.offer} · {f.detail}</div></div>
              <div className="text-right"><div className="num text-xs text-muted">{new Date(f.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</div>{f.amount != null && <div className="num text-sm font-semibold">{fmt(f.amount)}</div>}</div>
            </li>))}</ul> : <p className="mt-3 text-sm text-muted">Clicks and conversions appear here as they happen.</p>}
        </div>
      </section>

      <section className="mt-6"><TrafficSources rows={mergeSources(srcRows.map((x: any) => ({ key: x.k, clicks: x.clicks, uniques: x.uniques, conversions: x.conv, value: x.gross })))} valueLabel="Gross" title={`Traffic sources · ${r.label}`} /></section>
    </>
  );
}
