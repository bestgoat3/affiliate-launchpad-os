import Link from '@/components/AppLink';
import { fmt } from '@/lib/money';
import { Icon } from './icons';
import CountUp from './CountUp';

/* Admin presentation kit: page headers, glass panels, KPI tiles with sparklines, avatars, banners. Server components only. */

export function AdminHead({ eyebrow, title, sub, right }: { eyebrow?: string; title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-uv">{eyebrow}</div>}
        <h1 className="text-[30px] font-semibold leading-[1.05] tracking-[-0.02em] sm:text-[38px]">{title}</h1>
        {sub && <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {right && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{right}</div>}
    </header>
  );
}

export function Panel({ title, eyebrow, action, children, className = '', pad = true, id }: { title?: React.ReactNode; eyebrow?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean; id?: string }) {
  return (
    <section id={id} className={`glass relative overflow-hidden ${className}`}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent opacity-80 [[data-theme=dark]_&]:opacity-10" />
      {(title || eyebrow || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
          <div>
            {eyebrow && <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">{eyebrow}</div>}
            {title && <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>}
          </div>
          {action}
        </div>
      )}
      <div className={pad ? 'p-5 sm:p-6' : 'pt-3'}>{children}</div>
    </section>
  );
}

/** Scroll wrapper for wide tables inside panels (keeps the page from scrolling sideways on phones). */
export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6 [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-uv/[.035]">{children}</div>;
}

export function Sparkline({ values, className = '', tone = 'uv', label }: { values: number[]; className?: string; tone?: 'uv' | 'good' | 'ink'; label?: string }) {
  const w = 120, h = 34;
  if (values.length < 2 || values.every((v) => v === 0)) return <div className={`h-[34px] ${className}`} aria-hidden><div className="mt-[26px] h-px w-full bg-line/10" /></div>;
  const max = Math.max(...values), min = Math.min(0, ...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 6)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const col = { uv: '#5B2EFF', good: '#0F7B5F', ink: 'currentColor' }[tone];
  const gid = `sg-${tone}-${values.length}-${Math.round(max)}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={`h-[34px] w-full ${className}`} role="img" aria-label={label ?? 'Trend'}>
      <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={col} stopOpacity=".22" /><stop offset="100%" stopColor={col} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#${gid})`} />
      <path d={d} fill="none" stroke={col} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.2" fill={col} />
    </svg>
  );
}

export function DeltaBadge({ value }: { value: number | null | undefined }) {
  if (value == null || !Number.isFinite(value)) return <span className="text-[12px] text-muted">no prior data</span>;
  const up = value > 0.05, down = value < -0.05;
  return (
    <span className={`num inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11.5px] font-semibold ${up ? 'bg-aqua/60 text-[#06463a]' : down ? 'bg-[#fde2df] text-bad' : 'bg-line/5 text-muted'}`}>
      {up && <Icon name="arrowUp" size={11} />}{down && <Icon name="arrowDown" size={11} />}{Math.abs(value).toFixed(0)}%
      <span className="sr-only">{up ? 'up' : down ? 'down' : 'flat'} versus previous period</span>
    </span>
  );
}

export function Kpi({ label, value, money = false, delta, hint, spark, feature = false }: { label: string; value: number | string; money?: boolean; delta?: number | null; hint?: React.ReactNode; spark?: number[]; feature?: boolean }) {
  const v = typeof value === 'number' ? <CountUp value={value} kind={money ? 'money' : 'int'} /> : value;
  return (
    <div className={`relative overflow-hidden rounded-xl2 border p-4 shadow-glass backdrop-blur-xl sm:p-5 ${feature ? 'border-transparent bg-ink text-pearl [[data-theme=dark]_&]:bg-[#221c3a]' : 'border-white/70 bg-card/60 [[data-theme=dark]_&]:border-white/[.08]'}`}>
      {feature && <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-uv/50 blur-3xl" />}
      <div className="relative flex flex-wrap-reverse items-start justify-between gap-x-2 gap-y-1.5">
        <div className={`min-w-0 text-[10.5px] font-semibold uppercase tracking-[0.14em] sm:tracking-[0.16em] ${feature ? 'text-pearl/60' : 'text-muted'}`}>{label}</div>
        {delta !== undefined && <DeltaBadge value={delta} />}
      </div>
      <div className="num relative mt-3 truncate text-[21px] font-semibold leading-none tracking-[-0.04em] min-[420px]:text-[24px] sm:text-[30px]">{v}</div>
      <div className={`relative mt-1.5 min-h-[18px] text-[12px] ${feature ? 'text-pearl/60' : 'text-muted'}`}>{hint}</div>
      {spark && <Sparkline values={spark} tone={feature ? 'ink' : 'uv'} className={`relative mt-2 ${feature ? 'text-iris' : ''}`} label={`${label}, last 30 days`} />}
    </div>
  );
}

const GRADS = ['from-uv to-[#8B6BFF]', 'from-[#0E0B1A] to-[#3b2f6b]', 'from-[#0F7B5F] to-[#5fc7ae]', 'from-[#c2410c] to-[#ffb27d]', 'from-[#7c3aed] to-[#c9b8ff]'];
export function Avatar({ name, partnerId, size = 32 }: { name: string; partnerId?: string; size?: number }) {
  const i = [...(name || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADS.length;
  const letters = (name || '?').split(/\s+/).map((s) => s[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br ${GRADS[i]} font-semibold text-white ring-2 ring-white/80 [[data-theme=dark]_&]:ring-white/10`} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      <span aria-hidden>{letters}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {partnerId && <img src={`/api/avatar/${partnerId}`} alt="" width={size} height={size} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
    </span>
  );
}

export function Banner({ tone = 'good', children }: { tone?: 'good' | 'warn' | 'bad' | 'info'; children: React.ReactNode }) {
  const t = { good: 'border-aqua bg-aqua/45 text-[#06463a]', warn: 'border-peach bg-peach/55 text-[#5f3200]', bad: 'border-[#f6c7c1] bg-[#fde2df] text-bad', info: 'border-iris/60 bg-iris/30 text-[#2c1385]' }[tone];
  const icon = tone === 'good' ? 'check' : tone === 'info' ? 'bolt' : 'alert';
  return <div role={tone === 'bad' ? 'alert' : 'status'} className={`mb-5 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-[14px] font-medium ${t}`}><Icon name={icon} size={17} className="mt-0.5" /><div>{children}</div></div>;
}

/** Pill segmented control built from links (works without JS, keyboard reachable). */
export function Segmented({ items, current }: { items: { key: string; label: string; href: string }[]; current: string }) {
  return (
    <div className="flex max-w-full gap-0.5 overflow-x-auto rounded-full border border-line/10 bg-card/60 p-1 [scrollbar-width:none]" role="tablist">
      {items.map((it) => (
        <Link key={it.key} href={it.href} role="tab" aria-selected={current === it.key}
          className={`whitespace-nowrap rounded-full ${items.length > 4 ? 'px-[7px] sm:px-3' : 'px-3'} py-1.5 text-[13px] font-medium transition-colors ${current === it.key ? 'bg-ink text-pearl shadow-sm [[data-theme=dark]_&]:bg-pearl [[data-theme=dark]_&]:text-ink' : 'text-muted hover:text-fg'}`}>{it.label}</Link>
      ))}
    </div>
  );
}

/** Horizontal split bar (e.g. gross = partner share + your share). */
export function SplitBar({ parts }: { parts: { label: string; value: number; className: string }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-line/5" role="img" aria-label={parts.map((p) => `${p.label} ${fmt(p.value)}`).join(', ')}>
        {total > 0 && parts.map((p) => <div key={p.label} className={p.className} style={{ width: `${(Math.max(0, p.value) / total) * 100}%` }} />)}
      </div>
      <ul className="mt-3 space-y-1.5 text-[13px]">
        {parts.map((p) => <li key={p.label} className="flex items-center justify-between gap-3"><span className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${p.className}`} />{p.label}</span><span className="num font-medium">{fmt(p.value)}{total > 0 && <span className="ml-2 text-muted">{((Math.max(0, p.value) / total) * 100).toFixed(0)}%</span>}</span></li>)}
      </ul>
    </div>
  );
}

export function StatusDot({ tone }: { tone: 'good' | 'warn' | 'bad' | 'idle' }) {
  const c = { good: 'bg-good', warn: 'bg-[#d97706]', bad: 'bg-bad', idle: 'bg-muted/50' }[tone];
  return <span aria-hidden className={`relative inline-flex h-2 w-2 rounded-full ${c}`}>{tone === 'good' && <span className="absolute inset-0 animate-ping rounded-full bg-good/50 motion-reduce:hidden" />}</span>;
}

export function EmptyState({ icon = 'spark', title, body, action }: { icon?: string; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line/15 px-6 py-10 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-iris/40 text-uv"><Icon name={icon} size={20} /></span>
      <div className="mt-3 font-semibold">{title}</div>
      {body && <p className="mx-auto mt-1 max-w-md text-[13.5px] text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
