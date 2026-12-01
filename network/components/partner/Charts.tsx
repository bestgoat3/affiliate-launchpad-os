import { fmt } from '@/lib/money';
import { SourceIcon, sourceLabel } from '@/components/SourceIcon';

const SHADES = ['#5B2EFF', '#8B6BFF', '#B8A4FF', '#7FD6C4', '#FFB98A', '#0E0B1A', '#C9B8FF', '#B8F0E6'];

/** Donut of clicks by source with platform icons in the legend. Each segment is keyboard-focusable. */
export function SourceDonut({ rows }: { rows: { key: string; clicks: number; conversions: number; value: number }[] }) {
  const total = rows.reduce((s, r) => s + r.clicks, 0);
  if (!total) return null;
  const top = rows.slice(0, 7);
  const R = 70, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="grid items-center gap-6 sm:grid-cols-[200px_1fr]">
      <div className="relative mx-auto h-[200px] w-[200px]">
        <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" role="img" aria-label={`Clicks by source: ${top.map((r) => `${sourceLabel(r.key)} ${Math.round((r.clicks / total) * 100)}%`).join(', ')}`}>
          <circle cx="100" cy="100" r={R} fill="none" stroke="currentColor" strokeOpacity=".07" strokeWidth="22" />
          {top.map((r, i) => {
            const len = (r.clicks / total) * C;
            const seg = (
              <circle key={r.key} cx="100" cy="100" r={R} fill="none" stroke={SHADES[i % SHADES.length]} strokeWidth="22"
                strokeDasharray={`${Math.max(0, len - 2)} ${C}`} strokeDashoffset={-acc} tabIndex={0}
                className="cursor-pointer outline-none transition-[stroke-width] duration-200 hover:[stroke-width:28] focus-visible:[stroke-width:28] motion-safe:animate-[dash_1s_ease-out_both]">
                <title>{`${sourceLabel(r.key)}: ${r.clicks.toLocaleString()} clicks (${Math.round((r.clicks / total) * 100)}%)`}</title>
              </circle>
            );
            acc += len;
            return seg;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div><div className="num text-3xl font-semibold tracking-tight">{total.toLocaleString()}</div><div className="label mt-0.5">clicks</div></div>
        </div>
        <style>{`@keyframes dash{from{stroke-dasharray:0 ${C}}}`}</style>
      </div>
      <ul className="space-y-1.5">
        {top.map((r, i) => (
          <li key={r.key} className="flex items-center gap-3 rounded-[12px] px-2 py-1.5 hover:bg-line/[.04]">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SHADES[i % SHADES.length] }} />
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ink text-pearl [--icon-cut:#0E0B1A]"><SourceIcon source={r.key} size={14} /></span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{sourceLabel(r.key)}</span>
            <span className="num text-xs text-muted">{r.conversions} conv.</span>
            <span className="num w-12 text-right text-sm font-semibold">{Math.round((r.clicks / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Ranked horizontal bars (e.g. offers by clicks) with net and conversion detail. Rows are focusable. */
export function BarList({ rows, valueKey = 'clicks' }: { rows: { key: string; clicks: number; conversions: number; net: number }[]; valueKey?: 'clicks' | 'net' }) {
  const max = Math.max(1, ...rows.map((r) => r[valueKey]));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const w = (r[valueKey] / max) * 100;
        return (
          <li key={r.key} tabIndex={0} className="group rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-uv/40">
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-medium">{r.key}</span>
              <span className="num shrink-0 text-xs text-muted"><span className="text-fg">{r.clicks.toLocaleString()}</span> clicks · {r.conversions} conv. · <span className="font-semibold text-fg">{fmt(r.net)}</span></span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-line/[.07]">
              <div className="h-full rounded-full bg-gradient-to-r from-uv to-[#9C7BFF] transition-[filter] group-hover:brightness-110 motion-safe:animate-[grow_.9s_cubic-bezier(.2,.7,.2,1)_both]" style={{ width: `${Math.max(2, w)}%`, transformOrigin: 'left' }} />
            </div>
          </li>
        );
      })}
      <style>{`@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}`}</style>
    </ul>
  );
}

/** 24 columns: clicks by local hour of day. Hover or focus a column to read it. */
export function HourBars({ rows }: { rows: { key: string; clicks: number }[] }) {
  const byHour = new Map(rows.map((r) => [Number(String(r.key).slice(0, 2)), r.clicks]));
  const vals = Array.from({ length: 24 }, (_, h) => byHour.get(h) ?? 0);
  const max = Math.max(1, ...vals);
  const best = vals.indexOf(Math.max(...vals));
  const label = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;
  return (
    <figure>
      <div className="flex h-40 items-end gap-[3px] sm:gap-1.5" role="img" aria-label={`Clicks by hour. Busiest hour: ${label(best)}.`}>
        {vals.map((v, h) => (
          <div key={h} tabIndex={0} className="group relative flex h-full flex-1 items-end outline-none">
            <div className={`w-full rounded-t-[5px] transition-colors ${h === best && v > 0 ? 'bg-uv' : 'bg-iris/70 group-hover:bg-uv/70 group-focus-visible:bg-uv/70'} motion-safe:animate-[rise_.7s_cubic-bezier(.2,.7,.2,1)_both]`}
              style={{ height: `${Math.max(3, (v / max) * 100)}%`, animationDelay: `${h * 18}ms` }} />
            <div className="pointer-events-none absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[10px] text-pearl opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              {label(h)} · <span className="num">{v}</span>
            </div>
          </div>
        ))}
      </div>
      <figcaption className="mt-2 flex justify-between text-[10px] text-muted"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></figcaption>
      {vals.some((v) => v > 0) && <p className="mt-3 text-[13px] text-muted">Your audience clicks most around <b className="text-fg">{label(best)}</b>. Post an hour before.</p>}
    </figure>
  );
}
