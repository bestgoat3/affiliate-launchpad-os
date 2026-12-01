import { fmt } from '@/lib/money';

/** Smooth area chart, pure SVG (server-rendered). Hover a column to read its value. */
export default function AreaChart({ data, money = false, height = 200, label }: { data: { label: string; value: number }[]; money?: boolean; height?: number; label: string }) {
  const W = 600, H = height, padT = 14, padB = 4;
  const vals = data.map((d) => Number(d.value) || 0);
  const max = Math.max(1, ...vals);
  const niceMax = niceCeil(max);
  const n = Math.max(1, data.length - 1);
  const pts = vals.map((v, i) => [(i / n) * W, padT + (1 - v / niceMax) * (H - padT - padB)] as const);
  const line = smooth(pts);
  const area = `${line} L ${W} ${H} L 0 ${H} Z`;
  const total = vals.reduce((s, v) => s + v, 0);
  const fmtV = (v: number) => (money ? fmt(v) : v.toLocaleString('en-US'));
  const gid = `ag-${money ? 'm' : 'c'}`;
  const empty = total === 0;
  return (
    <figure className="relative">
      <div className="relative" style={{ height: H }}>
        {/* grid */}
        <div aria-hidden className="absolute inset-0 flex flex-col justify-between py-[14px]">
          {[0, 1, 2, 3].map((i) => <div key={i} className="border-t border-dashed border-line/[.08]" />)}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={`${label}. Total ${fmtV(total)} over ${data.length} days.`}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#5B2EFF" stopOpacity=".28" />
              <stop offset=".65" stopColor="#C9B8FF" stopOpacity=".12" />
              <stop offset="1" stopColor="#C9B8FF" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`${gid}-clip`}><rect x="0" y="-20" width={W} height={H + 40} className="motion-safe:animate-[reveal_1.3s_cubic-bezier(.2,.7,.2,1)_both]" /></clipPath>
          </defs>
          <g clipPath={`url(#${gid}-clip)`}>
            {!empty && <path d={area} fill={`url(#${gid})`} />}
            <path d={line} fill="none" stroke={empty ? 'currentColor' : '#5B2EFF'} strokeOpacity={empty ? 0.15 : 1} strokeWidth="2.25" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
        {/* hover columns */}
        <div className="absolute inset-0 flex">
          {data.map((d, i) => (
            <div key={i} className="group relative h-full flex-1" tabIndex={-1}>
              <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-uv/0 transition-colors group-hover:bg-uv/25" />
              <div className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[11px] text-pearl opacity-0 shadow-lg transition-opacity group-hover:opacity-100"
                style={{ top: `${(pts[i]?.[1] ?? H) / H * 100}%` }}>
                <span className="text-pearl/60">{d.label}</span> <span className="num font-semibold">{fmtV(vals[i])}</span>
              </div>
            </div>
          ))}
        </div>
        <span className="num absolute right-0 top-0 -translate-y-1 text-[10px] text-muted">{fmtV(niceMax)}</span>
      </div>
      <figcaption className="mt-2 flex justify-between text-[11px] text-muted">
        <span>{data[0]?.label}</span><span className="hidden sm:inline">{data[Math.floor(data.length / 2)]?.label}</span><span>{data[data.length - 1]?.label}</span>
      </figcaption>
      <style>{`@keyframes reveal{from{width:0}}`}</style>
    </figure>
  );
}

function niceCeil(v: number): number {
  const e = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

/** Monotone-ish smoothing with cubic Béziers (no overshoot below baseline). */
function smooth(p: readonly (readonly [number, number])[]): string {
  if (!p.length) return '';
  if (p.length === 1) return `M 0 ${p[0][1]} L 600 ${p[0][1]}`;
  let d = `M ${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[i + 1];
    const cx = (x1 - x0) / 2;
    d += ` C ${x0 + cx} ${y0}, ${x1 - cx} ${y1}, ${x1} ${y1}`;
  }
  return d;
}
