import { requirePartner } from '@/lib/auth';
import { asPartner } from '@/lib/db';
import { fmt } from '@/lib/money';
import AreaChart from '@/components/partner/AreaChart';
import PresentMode from '@/components/partner/PresentMode';
import { Header, Panel, Kpi } from '@/components/partner/Kit';
import { IconChart, IconEye, IconWallet } from '@/components/partner/Icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Monthly earnings' };

/** One calendar month (report timezone): total earnings, earnings per day, and the breakdown by offer. */
export default async function MonthStats({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { partner } = await requirePartner();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m ?? '') ? sp.m : null;
  const data = await asPartner(partner.id, async (t) => {
    const m = month ?? (await t.query(`select to_char(now() at time zone report_tz(), 'YYYY-MM') m`))[0].m;
    const win = `($1||'-01')::date`;
    const inMonth = (col: string) => `${col} >= (${win})::timestamp at time zone report_tz() and ${col} < ((${win}) + interval '1 month')::timestamp at time zone report_tz()`;
    const tot = (await t.query(`select coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::int net from ledger where ${inMonth('occurred_at')}`, [m]))[0];
    const clicks = (await t.query(`select count(*)::int n from clicks where not is_bot and ${inMonth('ts')}`, [m]))[0];
    const daily = await t.query(`select to_char(d, 'Mon DD') label, coalesce(sum(l.net_cents) filter (where l.status <> 'reversed'),0)::int value
      from generate_series(${win}, (${win}) + interval '1 month' - interval '1 day', interval '1 day') d
      left join ledger l on (l.occurred_at at time zone report_tz())::date = d::date
      group by d order by d`, [m]);
    const byOffer = await t.query(`select coalesce(o.name, 'Other') name, sum(x.net)::int net, sum(x.clicks)::int clicks from (
        select offer_id, sum(net_cents) filter (where status <> 'reversed') net, 0 clicks from ledger where ${inMonth('occurred_at')} group by offer_id
        union all select offer_id, 0, count(*) from clicks where not is_bot and ${inMonth('ts')} group by offer_id
      ) x left join partner_offer_catalog() o on o.id = x.offer_id group by 1 having sum(x.net) > 0 or sum(x.clicks) > 0 order by 2 desc, 3 desc`, [m]);
    const label = (await t.query(`select to_char((${win}), 'FMMonth YYYY') l`, [m]))[0].l as string;
    return { m, tot, clicks, daily, byOffer, label };
  });
  const max = Math.max(1, ...data.byOffer.map((r: any) => r.net));
  return (
    <>
      <PresentMode />
      <Header eyebrow={`Earnings · ${data.label}`} title={data.label} pop="earnings." sub="Every dollar this month, by day and by offer." />
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi label={`Net earnings · ${data.label.split(' ')[0]}`} value={fmt(data.tot.net, { cents: true })} hint="All offers combined" icon={<IconWallet size={16} />} tone="ink" />
        <Kpi label="Clicks" value={data.clicks.n.toLocaleString()} hint="Bots filtered out" icon={<IconEye size={16} />} />
        <Kpi label="Earnings per click" value={data.clicks.n ? fmt(Math.round(data.tot.net / data.clicks.n), { cents: true }) : '$0'} hint="Net" icon={<IconChart size={16} />} tone="peach" />
      </section>
      <section className="mt-4">
        <Panel title={`Earnings per day · ${data.label}`}><AreaChart data={data.daily as any} money label={`Earnings per day, ${data.label}`} /></Panel>
      </section>
      <section className="mt-4">
        <Panel title="Breakdown by offer">
          <div className="space-y-3">
            {data.byOffer.map((r: any) => (
              <div key={r.name}>
                <div className="flex items-baseline justify-between gap-3 text-sm"><span className="font-medium">{r.name}</span><span className="num font-semibold">{fmt(r.net, { cents: true })}</span></div>
                <div className="mt-1 flex items-center gap-2"><div className="h-2 flex-1 rounded-full bg-line/[.06]"><div className="h-2 rounded-full bg-[#6B4BFF]" style={{ width: `${Math.max(2, (r.net / max) * 100)}%` }} /></div><span className="num w-20 text-right text-xs text-muted">{r.clicks.toLocaleString()} clicks</span></div>
              </div>
            ))}
            <div className="flex items-baseline justify-between border-t border-line/10 pt-3 text-sm"><span className="font-semibold">Total</span><span className="num font-semibold">{fmt(data.tot.net, { cents: true })}</span></div>
          </div>
        </Panel>
      </section>
    </>
  );
}
