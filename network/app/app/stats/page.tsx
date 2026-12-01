import { requirePartner } from '@/lib/auth';
import { breakdown, partnerOverview, type Dim } from '@/lib/partner-data';
import { PageHead, Bars, Empty, pct, epc } from '@/components/ui';
import { Tabs } from '@/components/Shell';
import { fmt } from '@/lib/money';
import TrafficSources, { mergeSources } from '@/components/TrafficSources';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Stats' };
const DIMS: [Dim, string][] = [['source', 'By source'], ['offer', 'By offer'], ['link', 'By link'], ['device', 'By device'], ['os', 'By OS'], ['country', 'By country'], ['hour', 'By hour']];

export default async function Stats({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const dim = (DIMS.find(([d]) => d === sp.tab)?.[0] ?? 'source') as Dim;
  const { partner } = await requirePartner();
  const [rows, o] = await Promise.all([breakdown(partner.id, dim), partnerOverview(partner.id)]);
  return (
    <>
      <PageHead title="Stats" sub="This month. Clicks from bots are filtered out." />
      <div className="card mb-6"><div className="label">Clicks · last 30 days</div><div className="mt-4"><Bars data={o.dailyClicks as any} /></div></div>
      <Tabs items={DIMS} current={dim} />
      {dim === 'source' ? <TrafficSources rows={mergeSources(rows.map((r: any) => ({ key: r.key, clicks: r.clicks, uniques: r.uniques, conversions: r.conversions, value: r.net })))} title="Traffic sources · this month" /> : <div className="card overflow-x-auto">
        {rows.length ? (
          <table className="table"><thead><tr><th>{DIMS.find(([d]) => d === dim)![1].replace('By ', '')}</th><th className="text-right">Clicks</th><th className="text-right">Unique</th><th className="text-right">Conversions</th><th className="text-right">Conv. rate</th><th className="text-right">EPC</th><th className="text-right">Net</th></tr></thead>
            <tbody>{rows.map((r: any) => <tr key={r.key}><td>{r.key}</td><td className="num text-right">{r.clicks}</td><td className="num text-right">{r.uniques}</td><td className="num text-right">{r.conversions}</td><td className="num text-right">{pct(r.conversions, r.clicks)}</td><td className="num text-right">{epc(r.net, r.clicks)}</td><td className="num text-right font-semibold">{fmt(r.net)}</td></tr>)}</tbody></table>
        ) : <Empty title="No clicks yet this month" body="Share a link and your stats show up here within seconds." />}
      </div>}
    </>
  );
}
