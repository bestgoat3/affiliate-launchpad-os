import Link from '@/components/AppLink';
import { requireAdmin } from '@/lib/auth';
import { isDemoMode } from '@/lib/admin-data';
import { networkInsights, listMediaKits, recentSnapshots, compact } from '@/lib/insights';
import { fmt } from '@/lib/money';
import { AdminHead, Panel, Segmented, TableWrap, Banner } from '@/components/admin/kit';
import { Tile, Delta, BarList, HourBars, WeekBars, Funnel, CohortGrid } from '@/components/insights/Viz';
import { createKitAction, revokeKitAction, snapshotAction, sendReportAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Insights' };
const RANGES = [['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year'], ['all', 'All time']];
const money = (c: number) => fmt(c, { cents: false });
const dt = (d: string | Date) => new Date(d).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }) + ' PT';

export default async function InsightsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = ['overview', 'kits', 'weekly'].includes(sp.tab) ? sp.tab : 'overview';
  const demoOnly = await isDemoMode();
  const demo = sp.view === 'demo' || (sp.view !== 'real' && demoOnly);
  const range = sp.range ?? 'month';
  const qs = (o: Record<string, string>) => '?' + new URLSearchParams({ ...(sp.view ? { view: sp.view } : {}), range, ...o });
  const tabs = [{ key: 'overview', label: 'Analytics', href: qs({ tab: 'overview' }) }, { key: 'kits', label: 'Advertiser reports', href: qs({ tab: 'kits' }) }, { key: 'weekly', label: 'Weekly', href: qs({ tab: 'weekly' }) }];

  return (
    <>
      <AdminHead eyebrow={demo ? 'Demo view' : 'Grow the network'} title="Insights"
        sub="Everything an advertiser asks before they sign: who your creators are, what they drive, and how it is trending. Share a brand-safe report in one click."
        right={<Segmented current={tab} items={tabs} />} />
      {tab === 'overview' && <Overview range={range} demo={demo} qs={qs} sp={sp} />}
      {tab === 'kits' && <Kits sp={sp} demo={demo} />}
      {tab === 'weekly' && <Weekly sp={sp} />}
    </>
  );
}

async function Overview({ range, demo, qs, sp }: { range: string; demo: boolean; qs: (o: Record<string, string>) => string; sp: Record<string, string> }) {
  const i = await networkInsights(range, demo, sp.from, sp.to);
  const allGross = i.totals.gross + i.totals.house;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Segmented current={i.range.key} items={RANGES.map(([k, l]) => ({ key: k, label: l, href: qs({ range: k }) }))} />
        <Segmented current={demo ? 'demo' : 'real'} items={[{ key: 'real', label: 'Real data', href: `?view=real&range=${range}` }, { key: 'demo', label: 'Demo data', href: `?view=demo&range=${range}` }]} />
        <div className="flex w-full flex-wrap gap-2 lg:ml-auto lg:w-auto">
          <a className="btn-ghost btn-sm" title="Safe to share with advertisers: no creator names or your money" href={`/admin/insights/export?format=csv&range=${range}${demo ? '&demo=1' : ''}`}>Advertiser spreadsheet</a>
          <a className="btn-ghost btn-sm" title="For you only: includes creator names and your profit" href={`/admin/insights/export?format=csv&scope=internal&range=${range}${demo ? '&demo=1' : ''}`}>Full spreadsheet</a>
          <a className="btn-ghost btn-sm" title="Same numbers in a format other software can read" href={`/admin/insights/export?format=json&range=${range}${demo ? '&demo=1' : ''}`}>Data file</a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile dark label="Total revenue" value={money(allGross)} delta={i.growth.gross} sub={`vs previous ${i.range.key === 'all' ? 'period' : i.range.key}`} />
        <Tile label="Clicks" value={i.totals.clicks.toLocaleString('en-US')} delta={i.growth.clicks} sub={`${i.totals.uniques.toLocaleString('en-US')} unique`} />
        <Tile label="Conversions" value={i.totals.conversions.toLocaleString('en-US')} delta={i.growth.conversions} sub={`${i.totals.cvr}% conversion rate`} />
        <Tile label="Revenue per click" value={fmt(i.totals.epcGross, { cents: true })} sub="gross, creator traffic" />
        <Tile label="Active creators" value={i.creators.active} sub={`${i.creators.producing} producing · ${i.creators.onboarding} onboarding`} />
        <Tile label="Combined audience" value={compact(i.reach.followers)} sub={`self-reported · ${i.reach.creatorsReporting} creators`} />
        <Tile label="Creator payouts" value={money(i.totals.partnerNet)} sub={`your share ${money(i.totals.platform)}`} />
        <Tile label="House revenue" value={money(i.totals.house)} sub="your own traffic, no creator" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel title="Weekly trend" eyebrow="13 weeks" className="lg:col-span-2">
          <WeekBars weeks={i.weekly} />
          <div className="mt-4 grid grid-cols-3 gap-3 text-[12.5px]">
            <div className="rounded-xl border border-line/10 p-3"><div className="text-muted">Clicks, week over week</div><div className="mt-1"><Delta v={i.wow.clicks} /></div></div>
            <div className="rounded-xl border border-line/10 p-3"><div className="text-muted">Conversions, week over week</div><div className="mt-1"><Delta v={i.wow.conversions} /></div></div>
            <div className="rounded-xl border border-line/10 p-3"><div className="text-muted">Revenue, last 4 wk vs prior 4</div><div className="mt-1"><Delta v={i.mom.gross} /></div></div>
          </div>
        </Panel>
        <Panel title="Funnel" eyebrow={i.range.label}>
          <Funnel steps={[{ label: 'Landing views', value: i.funnel.views }, { label: 'Clicks', value: i.funnel.clicks }, { label: 'Conversions', value: i.funnel.conversions }]} />
          <p className="mt-4 text-[12.5px] text-muted">Median time to a creator&apos;s first conversion: <b className="text-fg">{i.firstConversion.medianDays == null ? 'n/a' : `${i.firstConversion.medianDays} days`}</b>{i.firstConversion.n ? ` (${i.firstConversion.n} creators)` : ''}.</p>
        </Panel>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel title="Traffic sources" eyebrow="Where clicks come from">
          <BarList icons rows={i.sources.map((s) => ({ key: s.key, label: s.label, value: s.clicks, note: `${s.share}% · ${s.cvr}% CVR` }))} empty="No clicks in this period." />
        </Panel>
        <Panel title="Creators by platform" eyebrow="Primary platform">
          <BarList icons rows={i.creators.byPlatform.map((p) => ({ key: p.platform, label: p.label, value: p.n }))} empty="No creator profiles yet." />
          <div className="mt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Audience by platform (self-reported)</div>
          <div className="mt-2"><BarList icons format={compact} rows={i.reach.byPlatform.map((p) => ({ key: p.platform, label: p.label, value: p.followers }))} empty="No follower counts yet." /></div>
        </Panel>
        <Panel title="Creators by tier">
          <BarList rows={i.creators.byTier.map((t) => ({ label: t.tier, value: t.n }))} empty="No creators yet." />
          <div className="mt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Compliance</div>
          <ul className="mt-2 space-y-1 text-[13px]">
            <li>Agreements signed: <b className="num">{i.compliance.agreements}</b> of {i.compliance.creators}</li>
            <li>Disclosure quiz passed: <b className="num">{i.compliance.quizPassed}</b> ({i.compliance.quizFirstTryRate}% first try)</li>
            <li>Average quiz attempts: <b className="num">{i.compliance.avgQuizAttempts ?? 'n/a'}</b></li>
          </ul>
        </Panel>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title="Performance by vertical" pad={false}>
          <TableWrap>
            <table className="w-full text-[13px] max-sm:[&_td]:whitespace-nowrap max-sm:[&_th]:whitespace-nowrap">
              <thead><tr className="text-left text-muted"><th className="px-4 py-2 font-medium">Vertical</th><th className="px-2 py-2 text-right font-medium">Clicks</th><th className="px-2 py-2 text-right font-medium">Conv.</th><th className="px-2 py-2 text-right font-medium">CVR</th><th className="px-2 py-2 text-right font-medium">EPC</th><th className="px-4 py-2 text-right font-medium">Revenue</th></tr></thead>
              <tbody>
                {i.verticals.map((v) => <tr key={v.vertical} className="border-t border-line/10"><td className="px-4 py-2 font-medium">{v.vertical}</td><td className="num px-2 text-right">{v.clicks}</td><td className="num px-2 text-right">{v.conversions}</td><td className="num px-2 text-right">{v.cvr}%</td><td className="num px-2 text-right">{fmt(v.epc, { cents: true })}</td><td className="num px-4 text-right">{money(v.gross)}</td></tr>)}
                {!i.verticals.length && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">No vertical activity in this period.</td></tr>}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
        <Panel title="Top offers" pad={false}>
          <TableWrap>
            <table className="w-full text-[13px] max-sm:[&_td]:whitespace-nowrap max-sm:[&_th]:whitespace-nowrap">
              <thead><tr className="text-left text-muted"><th className="px-4 py-2 font-medium">Offer</th><th className="px-2 py-2 text-right font-medium">Clicks</th><th className="px-2 py-2 text-right font-medium">Conv.</th><th className="px-2 py-2 text-right font-medium">CVR</th><th className="px-4 py-2 text-right font-medium">Revenue</th></tr></thead>
              <tbody>
                {i.offers.map((o) => <tr key={o.name} className="border-t border-line/10"><td className="px-4 py-2"><div className="font-medium">{o.name}</div><div className="text-[11.5px] text-muted">{o.vertical}</div></td><td className="num px-2 text-right">{o.clicks}</td><td className="num px-2 text-right">{o.conversions}</td><td className="num px-2 text-right">{o.cvr}%</td><td className="num px-4 text-right">{money(o.gross)}</td></tr>)}
                {!i.offers.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">No offer activity in this period.</td></tr>}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel title="Top creators" eyebrow="Ranked by creator earnings" className="lg:col-span-2" pad={false}>
          <TableWrap>
            <table className="w-full text-[13px] max-sm:[&_td]:whitespace-nowrap max-sm:[&_th]:whitespace-nowrap">
              <thead><tr className="text-left text-muted"><th className="px-4 py-2 font-medium">Creator</th><th className="px-2 py-2 font-medium">Shown to advertisers as</th><th className="px-2 py-2 text-right font-medium">Clicks</th><th className="px-2 py-2 text-right font-medium">Conv.</th><th className="px-4 py-2 text-right font-medium">Earned</th></tr></thead>
              <tbody>
                {i.topCreators.map((c) => <tr key={c.id} className="border-t border-line/10"><td className="px-4 py-2 font-medium"><Link href={`/admin/partners/${c.id}`} className="hover:underline">{c.name}</Link></td><td className="px-2 text-muted">{c.anon} ({c.platform}{c.followers ? `, ${compact(c.followers)}` : ''})</td><td className="num px-2 text-right">{c.clicks}</td><td className="num px-2 text-right">{c.conversions}</td><td className="num px-4 text-right">{money(c.net)}</td></tr>)}
                {!i.topCreators.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">No creator activity in this period.</td></tr>}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
        <Panel title="Best posting hours"><HourBars hours={i.hours} /></Panel>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel title="Creator retention" eyebrow="Weekly cohorts" className="lg:col-span-2"><CohortGrid cohorts={i.cohorts} /></Panel>
        <Panel title="Audience devices & geo">
          <BarList rows={i.devices.map((d) => ({ label: d.k, value: d.n, note: `${d.share}%` }))} empty="No clicks yet." />
          <div className="mt-4"><BarList rows={i.os.slice(0, 5).map((d) => ({ label: d.k, value: d.n, note: `${d.share}%` }))} empty="" /></div>
          <div className="mt-4"><BarList rows={i.geos.slice(0, 6).map((d) => ({ label: d.k === '??' ? 'Unknown' : d.k, value: d.n, note: `${d.share}%` }))} empty="" /></div>
        </Panel>
      </div>

      <Panel title="Offer demand from creators" eyebrow="Requests for offers you're not approved for yet — apply on the network first" className="mt-6">
        <BarList rows={i.demand.map((d) => ({ label: d.offer, value: d.requested + d.applied + d.approved, note: `${d.requested} waiting · ${d.applied} applied · ${d.approved} approved` }))} empty="No offer requests yet." />
      </Panel>
    </>
  );
}

async function Kits({ sp, demo }: { sp: Record<string, string>; demo: boolean }) {
  const kits = await listMediaKits();
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <Panel title="Create an advertiser report" eyebrow="Brand-safe and shareable" className="lg:col-span-2">
        {sp.kit && <div className="mb-4"><Banner tone="good">Report created. Copy this link now (it is shown once): <input readOnly className="input mt-2 w-full font-mono text-[12px]" value={sp.kit} aria-label="Report link" /> <a href={sp.kit} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-uv underline">Open report</a></Banner></div>}
        {sp.ok === 'revoked' && <div className="mb-4"><Banner tone="info">Link revoked. It no longer opens.</Banner></div>}
        <form action={createKitAction} className="space-y-3 text-[13px]">
          <label className="block"><span className="label">Title</span><input name="title" className="input mt-1 w-full" defaultValue="Noblevant creator network" maxLength={120} /></label>
          <label className="block"><span className="label">Period</span>
            <select name="range" className="input mt-1 w-full" defaultValue="month">{RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="block"><span className="label">Link expires after (days)</span><input name="days" type="number" min={1} max={365} defaultValue={30} className="input mt-1 w-full" /></label>
          <label className="flex items-center gap-2"><input type="checkbox" name="top_creators" defaultChecked /> Include anonymized top creators (e.g. &ldquo;Creator A (TikTok, 85K)&rdquo;)</label>
          {demo && <input type="hidden" name="demo" value="1" />}
          <p className="text-[12px] text-muted">Never included: creator names, handles, emails, payouts, revenue or your margins. Numbers are rounded. Audience is labelled self-reported.</p>
          <button className="btn-dark w-full">Create report link</button>
        </form>
      </Panel>
      <Panel title="Shared reports" eyebrow={`${kits.length} total`} className="lg:col-span-3" pad={false}>
        <TableWrap>
          <table className="w-full text-[13px] max-sm:[&_td]:whitespace-nowrap max-sm:[&_th]:whitespace-nowrap">
            <thead><tr className="text-left text-muted"><th className="px-4 py-2 font-medium">Report</th><th className="px-2 py-2 font-medium">Views</th><th className="px-2 py-2 font-medium">Status</th><th className="px-4 py-2" /></tr></thead>
            <tbody>
              {kits.map((k: any) => {
                const live = !k.revoked_at && new Date(k.expires_at) > new Date();
                return (
                  <tr key={k.id} className="border-t border-line/10">
                    <td className="px-4 py-2"><div className="font-medium">{k.title}</div><div className="text-[11.5px] text-muted">…{k.token_tail} · {k.range_key} · {dt(k.created_at)}</div></td>
                    <td className="num px-2">{k.views}{k.last_viewed_at ? <div className="text-[11px] text-muted">last {dt(k.last_viewed_at)}</div> : null}</td>
                    <td className="px-2">{k.revoked_at ? <span className="text-bad">Revoked</span> : live ? <span className="text-good">Live until {new Date(k.expires_at).toLocaleDateString('en-US')}</span> : <span className="text-muted">Expired</span>}</td>
                    <td className="px-4 text-right">{live && <form action={revokeKitAction}><input type="hidden" name="id" value={k.id} /><button className="btn-ghost btn-sm">Revoke</button></form>}</td>
                  </tr>
                );
              })}
              {!kits.length && <tr><td colSpan={4} className="px-4 py-8 text-muted"><span className="sticky left-4 block max-w-[calc(100vw-5rem)] whitespace-normal text-center sm:max-w-none">No reports yet. Create one above and send the link to an advertiser.</span></td></tr>}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}

async function Weekly({ sp }: { sp: Record<string, string> }) {
  const snaps = await recentSnapshots(26);
  return (
    <div className="space-y-6">
      {sp.ok === 'snapshots' && <Banner tone="good">Weekly snapshots refreshed.</Banner>}
      {sp.ok === 'sent' && <Banner tone="good">Last week&apos;s report was emailed to the owner inbox.</Banner>}
      <Panel title="Weekly snapshots" eyebrow="Stored every Monday at 6am PT and emailed to you" action={<div className="flex flex-wrap gap-2">
        <form action={snapshotAction}><input type="hidden" name="weeks" value="8" /><button className="btn-ghost btn-sm whitespace-nowrap">Fill in the last 8 weeks</button></form>
        <form action={sendReportAction}><button className="btn-dark btn-sm whitespace-nowrap">Email last week&apos;s report</button></form>
      </div>} pad={false}>
        {snaps.length ? (
        <TableWrap>
          <table className="w-full text-[13px] max-sm:[&_td]:whitespace-nowrap max-sm:[&_th]:whitespace-nowrap">
            <thead><tr className="text-left text-muted"><th className="px-4 py-2 font-medium">Week of</th><th className="px-2 py-2 text-right font-medium">Clicks</th><th className="px-2 py-2 text-right font-medium">Conv.</th><th className="px-2 py-2 text-right font-medium">CVR</th><th className="px-2 py-2 text-right font-medium">Revenue</th><th className="px-4 py-2 text-right font-medium">Active creators</th></tr></thead>
            <tbody>
              {[...snaps].reverse().map((s) => {
                const t = s.metrics?.internal?.totals ?? {};
                return <tr key={s.week_start} className="border-t border-line/10"><td className="px-4 py-2 font-medium">{s.week_start}</td><td className="num px-2 text-right">{t.clicks ?? 0}</td><td className="num px-2 text-right">{t.conversions ?? 0}</td><td className="num px-2 text-right">{t.cvr ?? 0}%</td><td className="num px-2 text-right">{money((t.gross ?? 0) + (t.house ?? 0))}</td><td className="num px-4 text-right">{s.metrics?.internal?.creators?.active ?? 0}</td></tr>;
              })}
            </tbody>
          </table>
        </TableWrap>
        ) : <p className="px-5 pb-8 pt-4 text-center text-sm text-muted sm:px-6">No snapshots yet. The first one is saved next Monday, or fill in the last 8 weeks now.</p>}
      </Panel>
      <details className="text-[12.5px] text-muted">
        <summary className="cursor-pointer">For your developer: pulling these numbers automatically</summary>
        <p className="mt-2 break-words">Pitch-deck data feed: <code>GET /api/insights/weekly?weeks=12</code> with <code>Authorization: Bearer INSIGHTS_TOKEN</code> (set the token on the server). The Monday email carries the same brand-safe numbers between <code>---METRICS-JSON---</code> and <code>---END---</code>.</p>
      </details>
    </div>
  );
}
