import { SourceIcon, sourceLabel } from '@/components/SourceIcon';
import { fmt } from '@/lib/money';
import type { SourceRow } from '@/components/TrafficSources';

const SHADES = ['#5B2EFF', '#8B6BFF', '#B8A4FF', '#7FD6C4', '#FFB98A', '#0E0B1A', '#C9B8FF', '#B8F0E6'];

/** Where clicks come from: one stacked bar + ranked list with platform icons. */
export default function SourceMix({ rows, limit = 6 }: { rows: SourceRow[]; limit?: number }) {
  const total = rows.reduce((s, r) => s + r.clicks, 0);
  if (!total) return null;
  const top = rows.slice(0, limit);
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-line/10" role="img" aria-label={top.map((r) => `${sourceLabel(r.key)} ${Math.round((r.clicks / total) * 100)}%`).join(', ')}>
        {top.map((r, i) => <div key={r.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(r.clicks / total) * 100}%`, background: SHADES[i % SHADES.length] }} />)}
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {top.map((r, i) => (
          <li key={r.key} className="flex items-center gap-3 rounded-[14px] border border-line/[.06] bg-card/60 px-3 py-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-ink text-pearl [--icon-cut:#0E0B1A]"><SourceIcon source={r.key} size={15} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-medium"><span className="h-2 w-2 rounded-full" style={{ background: SHADES[i % SHADES.length] }} />{sourceLabel(r.key)}</div>
              <div className="text-[11px] text-muted"><span className="num">{r.clicks.toLocaleString()}</span> clicks · <span className="num">{r.conversions}</span> conv.</div>
            </div>
            <div className="text-right">
              <div className="num text-sm font-semibold">{Math.round((r.clicks / total) * 100)}%</div>
              <div className="num text-[11px] text-muted">{fmt(r.value)}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
