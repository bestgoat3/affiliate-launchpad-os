import Link from '@/components/AppLink';
import { fmt } from '@/lib/money';

export function Aurora({ dense = false }: { dense?: boolean }) {
  // Soft glows painted as radial gradients (no CSS blur filter): same look, a fraction of the paint
  // cost on phones. Only transform is animated, on its own compositor layer.
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden [contain:strict] [transform:translateZ(0)]">
      <div className="absolute -left-[25%] -top-[30%] h-[80vmax] w-[80vmax] animate-drift opacity-60 [will-change:transform] [background:radial-gradient(closest-side,rgb(201_184_255/.9),rgb(201_184_255/0))]" />
      <div className="absolute -right-[30%] top-0 h-[70vmax] w-[70vmax] animate-drift opacity-50 [animation-delay:-7s] [will-change:transform] [background:radial-gradient(closest-side,rgb(255_210_176/.9),rgb(255_210_176/0))]" />
      <div className={`absolute bottom-[-35%] left-[10%] h-[75vmax] w-[75vmax] animate-drift [animation-delay:-14s] [will-change:transform] [background:radial-gradient(closest-side,rgb(184_240_230/.9),rgb(184_240_230/0))] ${dense ? 'opacity-40' : 'opacity-55'}`} />
    </div>
  );
}

/** Monogram tile built only from the brand name's first letter. */
export function Mark({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span aria-hidden className="relative inline-grid shrink-0 place-items-center rounded-[28%] bg-ink font-semibold text-pearl shadow-glass" style={{ width: size, height: size, fontSize: size * 0.5 }}>
      {(name.trim()[0] ?? '·').toUpperCase()}
      <span className="absolute right-[22%] top-[20%] h-[12%] w-[12%] rounded-full bg-iris" />
    </span>
  );
}

export function Logo({ name, href = '/' }: { name: string; href?: string }) {
  return (
    <Link href={href} className="inline-flex min-h-[44px] items-center gap-2.5 font-semibold tracking-tight">
      <Mark name={name} />
      <span className="text-[17px]">{name}</span>
    </Link>
  );
}

export function Stat({ label, value, delta, hint, money = false }: { label: string; value: number | string; delta?: number | null; hint?: string; money?: boolean }) {
  const v = typeof value === 'number' && money ? fmt(value) : typeof value === 'number' ? value.toLocaleString('en-US') : value;
  return (
    <div className="card">
      <div className="label">{label}</div>
      <div className="num mt-2 text-[28px] font-semibold leading-none sm:text-[32px]">{v}</div>
      <div className="mt-2 flex min-h-[18px] items-center gap-2 text-xs text-muted">
        {delta != null && Number.isFinite(delta) && (
          <span className={`num font-semibold ${delta > 0 ? 'text-good' : delta < 0 ? 'text-bad' : ''}`}>{delta > 0 ? '▲' : delta < 0 ? '▼' : '•'} {Math.abs(delta).toFixed(0)}%</span>
        )}
        {hint && <span>{hint}</span>}
      </div>
    </div>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'uv' }) {
  const t = { neutral: '', good: 'bg-aqua/60 border-transparent text-[#06463a]', warn: 'bg-peach/70 border-transparent text-[#5f3200]', bad: 'bg-[#fde2df] border-transparent text-bad', uv: 'bg-iris/50 border-transparent text-[#2c1385]' }[tone];
  return <span className={`chip ${t}`}>{children}</span>;
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl2 border border-dashed border-line/15 p-8 text-center">
      <div className="font-semibold">{title}</div>
      {body && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Minimal SVG bar/area chart (no client JS). */
export function Bars({ data, height = 140, money = false }: { data: { label: string; value: number }[]; height?: number; money?: boolean }) {
  if (!data.length) return <Empty title="No data in this range yet" />;
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 100 / data.length;
  return (
    <figure>
      <svg viewBox={`0 0 100 ${height / 2}`} preserveAspectRatio="none" className="h-[140px] w-full" role="img" aria-label="Chart">
        {data.map((d, i) => {
          const h = (d.value / max) * (height / 2 - 4);
          return <rect key={i} x={i * w + w * 0.15} y={height / 2 - h} width={w * 0.7} height={Math.max(h, 0.4)} rx={0.8} className="fill-uv/80"><title>{`${d.label}: ${money ? fmt(d.value) : d.value}`}</title></rect>;
        })}
      </svg>
      <figcaption className="mt-1 flex justify-between text-[11px] text-muted"><span>{data[0].label}</span><span>{data[data.length - 1].label}</span></figcaption>
    </figure>
  );
}

export function Progress({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 100;
  return (
    <div>
      <div className="h-2.5 overflow-hidden rounded-full bg-line/10" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full rounded-full bg-gradient-to-r from-uv to-[#8B6BFF]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function SectionTitle({ eyebrow, title, pop, after, sub }: { eyebrow?: string; title: string; pop?: string; after?: string; sub?: string }) {
  return (
    <div className="max-w-2xl">
      {eyebrow && <div className="label mb-3">{eyebrow}</div>}
      <h2 className="text-[32px] font-semibold leading-[1.05] tracking-tight sm:text-[44px]">
        {title} {pop && <span className="pop">{pop}</span>} {after}
      </h2>
      {sub && <p className="mt-4 text-[17px] leading-relaxed text-muted">{sub}</p>}
    </div>
  );
}

export function PageHead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight sm:text-[30px]">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const pct = (n: number, d: number) => (d > 0 ? `${((n / d) * 100).toFixed(1)}%` : '0%');
export const epc = (cents: number, clicks: number) => (clicks > 0 ? fmt(Math.round(cents / clicks), { cents: true }) : '$0.00');
export const delta = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : cur > 0 ? 100 : null);
