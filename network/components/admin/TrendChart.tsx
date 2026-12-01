'use client';
import { useMemo, useState } from 'react';

export type DayPoint = { day: string; gross: number; profit: number; clicks: number; conversions: number };
const METRICS = [
  { key: 'gross', label: 'Revenue', money: true },
  { key: 'profit', label: 'Your profit', money: true },
  { key: 'clicks', label: 'Clicks', money: false },
  { key: 'conversions', label: 'Conversions', money: false },
] as const;
type MKey = (typeof METRICS)[number]['key'];
const money = (c: number) => '$' + (c / 100).toLocaleString('en-US', { maximumFractionDigits: 0 });
const short = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** Real daily series with metric switcher, drawn line + area, hover/keyboard tooltip. */
export default function TrendChart({ data }: { data: DayPoint[] }) {
  const [m, setM] = useState<MKey>('gross');
  const [hover, setHover] = useState<number | null>(null);
  const meta = METRICS.find((x) => x.key === m)!;
  const W = 640, H = 220, PL = 8, PR = 8, PT = 16, PB = 26;
  const vals = data.map((d) => d[m]);
  const max = Math.max(1, ...vals);
  const x = (i: number) => PL + (data.length > 1 ? (i / (data.length - 1)) * (W - PL - PR) : (W - PL - PR) / 2);
  const y = (v: number) => PT + (1 - v / max) * (H - PT - PB);
  const line = useMemo(() => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[m]).toFixed(1)}`).join(' '), [data, m, max]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = vals.reduce((a, b) => a + b, 0);
  const fmtV = (v: number) => (meta.money ? money(v) : v.toLocaleString('en-US'));
  const grid = [0.25, 0.5, 0.75, 1].map((f) => max * f);
  const h = hover != null ? data[hover] : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full gap-0.5 overflow-x-auto rounded-full border border-line/10 bg-card/60 p-1 [scrollbar-width:none]" role="tablist" aria-label="Chart metric">
          {METRICS.map((x2) => (
            <button key={x2.key} type="button" role="tab" aria-selected={m === x2.key} onClick={() => setM(x2.key)}
              className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12px] font-medium transition-colors sm:px-3 sm:text-[12.5px] ${m === x2.key ? 'bg-ink text-pearl [[data-theme=dark]_&]:bg-pearl [[data-theme=dark]_&]:text-ink' : 'text-muted hover:text-fg'}`}>{x2.label}</button>
          ))}
        </div>
        <div className="text-right">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">{h ? short(h.day) : `Last ${data.length} days`}</div>
          <div className="num text-[22px] font-semibold tracking-[-0.03em]">{fmtV(h ? h[m] : total)}</div>
        </div>
      </div>
      <div className="relative mt-3">
        <svg key={m} viewBox={`0 0 ${W} ${H}`} className="h-[220px] w-full touch-none select-none" role="img"
          aria-label={`${meta.label} by day, total ${fmtV(total)}`}
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const px = ((e.clientX - r.left) / r.width) * W;
            const i = Math.round(((px - PL) / (W - PL - PR)) * (data.length - 1));
            setHover(Math.max(0, Math.min(data.length - 1, i)));
          }}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') setHover((v) => Math.min(data.length - 1, (v ?? -1) + 1));
            if (e.key === 'ArrowLeft') setHover((v) => Math.max(0, (v ?? data.length) - 1));
            if (e.key === 'Escape') setHover(null);
          }}>
          <defs>
            <linearGradient id="tc-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#5B2EFF" stopOpacity=".28" /><stop offset="100%" stopColor="#5B2EFF" stopOpacity="0" /></linearGradient>
          </defs>
          {grid.map((g) => <g key={g}><line x1={PL} x2={W - PR} y1={y(g)} y2={y(g)} stroke="currentColor" strokeOpacity=".07" /><text x={PL + 2} y={y(g) - 5} textAnchor="start" className="fill-current text-[10px] opacity-40">{fmtV(Math.round(g))}</text></g>)}
          {data.length > 1 && <path d={`${line} L${x(data.length - 1)},${H - PB} L${x(0)},${H - PB} Z`} fill="url(#tc-fill)" className="animate-[fadein_.8s_ease_both] motion-reduce:animate-none" />}
          <path d={line} fill="none" stroke="#5B2EFF" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" pathLength={1}
            className="[stroke-dasharray:1] [stroke-dashoffset:0] animate-[draw_1.1s_cubic-bezier(.2,.7,.2,1)_both] motion-reduce:animate-none" />
          {[0, Math.floor((data.length - 1) / 2), data.length - 1].filter((v, i, a) => a.indexOf(v) === i && data[v]).map((i) => (
            <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'} className="fill-current text-[10.5px] opacity-50">{short(data[i].day)}</text>
          ))}
          {h && hover != null && <g>
            <line x1={x(hover)} x2={x(hover)} y1={PT} y2={H - PB} stroke="#5B2EFF" strokeOpacity=".35" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(h[m])} r="5" fill="#fff" stroke="#5B2EFF" strokeWidth="2.2" />
          </g>}
        </svg>
        {h && hover != null && (
          <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl border border-white/70 bg-card/95 px-3 py-2 text-[12px] shadow-glass backdrop-blur-xl"
            style={{ left: `${(x(hover) / W) * 100}%` }}>
            <div className="font-semibold">{short(h.day)}</div>
            <div className="num mt-0.5 grid grid-cols-[auto_auto] gap-x-3 text-muted">
              <span>Revenue</span><span className="text-right text-fg">{money(h.gross)}</span>
              <span>Profit</span><span className="text-right text-fg">{money(h.profit)}</span>
              <span>Clicks</span><span className="text-right text-fg">{h.clicks.toLocaleString('en-US')}</span>
              <span>Conv.</span><span className="text-right text-fg">{h.conversions}</span>
            </div>
          </div>
        )}
      </div>
      <style>{`@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes fadein{from{opacity:0}to{opacity:1}}`}</style>
    </div>
  );
}
