import { requirePartner } from '@/lib/auth';
import { breakdown, partnerOverview, type Dim } from '@/lib/partner-data';
import { pct, epc } from '@/components/ui';
import { Tabs } from '@/components/Shell';
import { fmt } from '@/lib/money';
import TrafficSources, { mergeSources } from '@/components/TrafficSources';
import AreaChart from '@/components/partner/AreaChart';
import { SourceDonut, BarList, HourBars } from '@/components/partner/Charts';
import { Header, Panel, Kpi, Live, EmptyState } from '@/components/partner/Kit';
import { IconChart, IconClock, IconEye, IconSpark, IconWallet } from '@/components/partner/Icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Stats' };
const DIMS: [Dim, string][] = [['source', 'By source'], ['offer', 'By offer'], ['link', 'By link'], ['device', 'By device'], ['os', 'By OS'], ['country', 'By country'], ['hour', 'By hour']];

export default async function Stats({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const dim = (DIMS.find(([d]) => d === sp.tab)?.[0] ?? 'source') as Dim;
  const { partner } = await requirePartner();
  const [rows, o, bySource, byOffer, byHour] = await Promise.all([
    breakdown(partner.id, dim), partnerOverview(partner.id), breakdown(partner.id, 'source'), breakdown(partner.id, 'offer'), breakdown(partner.id, 'hour'),
  ]);
  const sources = mergeSources(bySource.map((r: any) => ({ key: r.key, clicks: r.clicks, uniques: r.uniques, conversions: r.conversions, value: r.net })));
  const hasClicks = o.traffic.clicks > 0;
  return (
    <>
      <Header eyebrow="Stats · this month" title="See what" pop="actually works." sub="Every click, by where it came from, which link, device and hour. Bots and link previews are filtered out." right={<Live>Live</Live>} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Clicks" value={o.traffic.clicks.toLocaleString()} hint={`${o.traffic.uniques.toLocaleString()} unique`} icon={<IconEye size={16} />} />
        <Kpi label="Conversions" value={o.monthConv.n} hint={`${pct(o.monthConv.n, o.traffic.clicks)} of clicks`} icon={<IconSpark size={16} />} tone="aqua" />
        <Kpi label="Earnings per click" value={epc(o.monthConv.net, o.traffic.clicks)} hint="Net" icon={<IconChart size={16} />} tone="peach" />
        <Kpi label="Net this month" value={fmt(o.earn.month)} hint="Posted earnings" icon={<IconWallet size={16} />} tone="ink" />
      </section>

      <section className="mt-4">
        <Panel title="Clicks · last 30 days">
          {hasClicks || o.dailyClicks.some((d: any) => Number(d.value) > 0) ? <AreaChart data={o.dailyClicks as any} label="Clicks per day, last 30 days" />
            : <EmptyState icon={<IconChart size={20} />} title="No clicks yet" body="Share a link and your chart starts drawing within seconds." />}
        </Panel>
      </section>

      {hasClicks && (
        <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Panel title="Sources">{sources.length ? <SourceDonut rows={sources} /> : null}</Panel>
          <Panel title="Offers">{byOffer.length ? <BarList rows={byOffer as any} /> : null}</Panel>
          <Panel title={<span className="inline-flex items-center gap-1.5"><IconClock size={13} />Best time to post</span>} className="lg:col-span-2"><HourBars rows={byHour as any} /></Panel>
        </section>
      )}

      <section className="mt-8">
        <h2 className="label mb-3">Full breakdown</h2>
        <Tabs items={DIMS} current={dim} />
        {dim === 'source' ? <TrafficSources rows={mergeSources(rows.map((r: any) => ({ key: r.key, clicks: r.clicks, uniques: r.uniques, conversions: r.conversions, value: r.net })))} title="Traffic sources · this month" /> : (
          <Panel className="overflow-x-auto">
            {rows.length ? (
              <table className="table"><thead><tr><th>{DIMS.find(([d]) => d === dim)![1].replace('By ', '')}</th><th className="text-right">Clicks</th><th className="text-right">Unique</th><th className="text-right">Conversions</th><th className="text-right">Conv. rate</th><th className="text-right">EPC</th><th className="text-right">Net</th></tr></thead>
                <tbody>{rows.map((r: any) => <tr key={r.key} className="transition-colors hover:bg-line/[.03]"><td className="font-medium">{r.key}</td><td className="num text-right">{r.clicks}</td><td className="num text-right">{r.uniques}</td><td className="num text-right">{r.conversions}</td><td className="num text-right">{pct(r.conversions, r.clicks)}</td><td className="num text-right">{epc(r.net, r.clicks)}</td><td className="num text-right font-semibold">{fmt(r.net)}</td></tr>)}</tbody></table>
            ) : <EmptyState icon={<IconEye size={20} />} title="No clicks yet this month" body="Share a link and your stats show up here within seconds." />}
          </Panel>
        )}
      </section>
    </>
  );
}
