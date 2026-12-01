import { SourceTag } from './SourceIcon';
import { fmt } from '@/lib/money';
import { normalizeSource } from '@/lib/sources';

export interface SourceRow { key: string; clicks: number; uniques: number; conversions: number; value: number }

/** Merge raw keys (old rows may hold hosts or aliases) into the canonical source list. */
export function mergeSources(rows: { key: string; clicks: number; uniques?: number; conversions?: number; value?: number }[]): SourceRow[] {
  const m = new Map<string, SourceRow>();
  for (const r of rows) {
    const k = normalizeSource(r.key);
    const cur = m.get(k) ?? { key: k, clicks: 0, uniques: 0, conversions: 0, value: 0 };
    cur.clicks += Number(r.clicks) || 0; cur.uniques += Number(r.uniques) || 0;
    cur.conversions += Number(r.conversions) || 0; cur.value += Number(r.value) || 0;
    m.set(k, cur);
  }
  return [...m.values()].sort((a, b) => b.clicks - a.clicks || b.value - a.value);
}

/** Icon + name + clicks + unique + share bar + conversions + EPC (+ value). `valueLabel` is "Net" for partners, "Gross" for admin. */
export default function TrafficSources({ rows, valueLabel = 'Net', title = 'Traffic sources', empty = 'No clicks yet. Share a link and sources show up here within seconds.' }:
  { rows: SourceRow[]; valueLabel?: string; title?: string; empty?: string }) {
  const total = rows.reduce((s, r) => s + r.clicks, 0);
  return (
    <div className="card overflow-x-auto" data-testid="traffic-sources">
      <div className="mb-3 flex items-center justify-between"><div className="label">{title}</div><span className="text-xs text-muted">{total.toLocaleString()} clicks</span></div>
      {rows.length === 0 ? <p className="py-6 text-center text-sm text-muted">{empty}</p> : (
        <table className="table">
          <thead><tr><th>Source</th><th className="text-right">Clicks</th><th className="text-right">Unique</th><th className="w-[22%]">Share</th><th className="text-right">Conv.</th><th className="text-right">EPC</th><th className="text-right">{valueLabel}</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const share = total ? r.clicks / total : 0;
              return (
                <tr key={r.key}>
                  <td><SourceTag source={r.key} className="font-medium" /></td>
                  <td className="num text-right">{r.clicks.toLocaleString()}</td>
                  <td className="num text-right">{r.uniques.toLocaleString()}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line/10" role="img" aria-label={`${(share * 100).toFixed(1)}% of clicks`}>
                        <div className="h-full rounded-full bg-uv" style={{ width: `${Math.max(2, share * 100)}%` }} />
                      </div>
                      <span className="num w-12 text-right text-xs text-muted">{(share * 100).toFixed(1)}%</span>
                    </div>
                  </td>
                  <td className="num text-right">{r.conversions}</td>
                  <td className="num text-right">{r.clicks ? fmt(Math.round(r.value / r.clicks), { cents: true }) : '$0.00'}</td>
                  <td className="num text-right font-semibold">{fmt(r.value)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
