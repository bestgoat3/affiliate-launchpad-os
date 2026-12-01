import { SourceIcon } from '@/components/SourceIcon';

/** Small, dependency-free server-rendered visuals for the insights page and media kit. */

export function Delta({ v, suffix = '%' }: { v: number | null | undefined; suffix?: string }) {
  if (v == null) return <span className="text-[12px] text-muted">new</span>;
  const up = v >= 0;
  return <span className={`num text-[12px] font-semibold ${up ? 'text-good' : 'text-bad'}`}>{up ? '▲' : '▼'} {Math.abs(v)}{suffix}</span>;
}

export function Tile({ label, value, sub, delta, dark = false }: { label: string; value: React.ReactNode; sub?: React.ReactNode; delta?: number | null; dark?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${dark ? 'border-transparent bg-ink text-pearl' : 'border-line/10 bg-card/70'}`}>
      <div className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${dark ? 'text-pearl/60' : 'text-muted'}`}>{label}</div>
      <div className="num mt-2 text-[26px] font-semibold leading-none tracking-[-0.03em]">{value}</div>
      <div className="mt-2 flex items-center gap-2 text-[12px]">{delta !== undefined && <Delta v={delta} />}{sub && <span className={dark ? 'text-pearl/60' : 'text-muted'}>{sub}</span>}</div>
    </div>
  );
}

/** Horizontal bars with optional platform icon. */
export function BarList({ rows, format = (v) => v.toLocaleString('en-US'), icons = false, empty = 'No data yet.' }:
  { rows: { label: string; value: number; key?: string; note?: string }[]; format?: (v: number) => string; icons?: boolean; empty?: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="text-[13px]">
          <div className="mb-1 flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 font-medium">{icons && <SourceIcon source={r.key ?? r.label} size={15} className="shrink-0 text-fg/80" />}<span className="truncate">{r.label}</span></span>
            <span className="num shrink-0 text-muted">{format(r.value)}{r.note ? <span className="ml-2 text-[11.5px]">{r.note}</span> : null}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line/10"><div className="h-full rounded-full bg-uv" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** 24 hour columns. */
export function HourBars({ hours }: { hours: { hour: number; clicks: number }[] }) {
  const max = Math.max(1, ...hours.map((h) => h.clicks));
  const best = hours.reduce((a, b) => (b.clicks > a.clicks ? b : a), hours[0]);
  const lbl = (h: number) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
  return (
    <div>
      <div className="flex h-28 items-end gap-[3px]" role="img" aria-label={`Clicks by hour. Busiest hour ${lbl(best?.hour ?? 0)}.`}>
        {hours.map((h) => (
          <div key={h.hour} title={`${lbl(h.hour)}: ${h.clicks} clicks`} className={`flex-1 rounded-t ${h.hour === best?.hour && h.clicks > 0 ? 'bg-uv' : 'bg-iris/60'}`} style={{ height: `${Math.max(3, (h.clicks / max) * 100)}%` }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-muted"><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>11p</span></div>
      {best?.clicks ? <p className="mt-2 text-[12.5px] text-muted">Busiest hour: <b className="text-fg">{lbl(best.hour)}</b> (report timezone).</p> : null}
    </div>
  );
}

/** Weekly bars (clicks) with conversion dots. */
export function WeekBars({ weeks }: { weeks: { week: string; clicks: number; conversions: number }[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.clicks));
  const short = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return (
    <div>
      <div className="flex h-36 items-end gap-1.5" role="img" aria-label="Weekly clicks and conversions">
        {weeks.map((w) => (
          <div key={w.week} className="group relative flex h-full flex-1 flex-col justify-end" title={`Week of ${short(w.week)}: ${w.clicks} clicks, ${w.conversions} conversions`}>
            <div className="rounded-t-md bg-gradient-to-t from-uv to-iris" style={{ height: `${Math.max(2, (w.clicks / max) * 100)}%` }} />
            {w.conversions > 0 && <div className="num absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-semibold text-uv">{w.conversions}</div>}
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] text-muted"><span>{weeks[0] && short(weeks[0].week)}</span><span>{weeks.length > 0 && short(weeks[weeks.length - 1].week)}</span></div>
    </div>
  );
}

export function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="space-y-2">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1].value : null;
        return (
          <li key={s.label}>
            <div className="mb-1 flex items-baseline justify-between text-[13px]"><span className="font-medium">{s.label}</span><span className="num">{s.value.toLocaleString('en-US')}{prev != null && prev > 0 ? <span className="ml-2 text-[11.5px] text-muted">{((s.value / prev) * 100).toFixed(1)}% of previous</span> : null}</span></div>
            <div className="h-3 overflow-hidden rounded-full bg-line/10"><div className="h-full rounded-full bg-ink [[data-theme=dark]_&]:bg-pearl" style={{ width: `${Math.max(1.5, (s.value / top) * 100)}%` }} /></div>
          </li>
        );
      })}
    </ol>
  );
}

/** Cohort retention heat grid: -1 = not reached yet. */
export function CohortGrid({ cohorts }: { cohorts: { cohort: string; size: number; retention: number[] }[] }) {
  if (!cohorts.length) return <p className="py-6 text-center text-sm text-muted">Cohorts appear once creators join.</p>;
  const short = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-separate border-spacing-1 text-[12px]">
        <thead><tr className="text-left text-muted"><th className="font-medium">Joined week</th><th className="font-medium">Creators</th>{Array.from({ length: 8 }, (_, i) => <th key={i} className="text-center font-medium">W{i}</th>)}</tr></thead>
        <tbody>
          {cohorts.map((c) => (
            <tr key={c.cohort}>
              <td className="whitespace-nowrap">{short(c.cohort)}</td>
              <td className="num">{c.size}</td>
              {c.retention.map((r, i) => (
                <td key={i} className="num rounded-md text-center" style={r < 0 ? undefined : { background: `rgba(91,46,255,${0.08 + (r / 100) * 0.72})`, color: r > 55 ? '#fff' : undefined }}>
                  {r < 0 ? '' : `${Math.round(r)}%`}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11.5px] text-muted">Share of each signup week&apos;s creators who drove at least one click in week N after joining.</p>
    </div>
  );
}
