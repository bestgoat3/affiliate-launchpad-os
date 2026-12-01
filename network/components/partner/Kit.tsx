import { fmt } from '@/lib/money';

/** Page header: small eyebrow, big confident title with one serif pop phrase, optional actions. */
export function Header({ eyebrow, title, pop, sub, right }: { eyebrow?: string; title: string; pop?: string; sub?: string; right?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-9">
      <div className="min-w-0">
        {eyebrow && <div className="label mb-2.5">{eyebrow}</div>}
        <h1 className="text-[34px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[46px]">
          {title}{pop && <> <span className="pop tracking-[-0.01em]">{pop}</span></>}
        </h1>
        {sub && <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base">{sub}</p>}
      </div>
      {right && <div className="flex flex-wrap gap-2">{right}</div>}
    </header>
  );
}

/** Glass panel with an optional titled header row. */
export function Panel({ title, aside, children, className = '', id }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`relative overflow-hidden rounded-[22px] border border-white/70 bg-card/65 p-5 shadow-[0_1px_0_rgba(255,255,255,.75)_inset,0_1px_2px_rgba(14,11,26,.04),0_24px_60px_-28px_rgba(14,11,26,.22)] backdrop-blur-2xl sm:p-6 [[data-theme=dark]_&]:border-white/[.07] [[data-theme=dark]_&]:bg-[rgb(27_23_44/.72)] ${className}`}>
      {(title || aside) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="label">{title}</h2>}
          {aside && <div className="text-xs text-muted">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Compact KPI with an icon chip. */
export function Kpi({ label, value, hint, icon, tone = 'iris' }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; tone?: 'iris' | 'aqua' | 'peach' | 'ink' }) {
  const chip = { iris: 'bg-iris/45 text-[#2c1385]', aqua: 'bg-aqua/70 text-[#06463a]', peach: 'bg-peach/70 text-[#5f3200]', ink: 'bg-ink text-pearl' }[tone];
  return (
    <div className="rounded-[18px] border border-line/[.07] bg-card/70 p-4 transition-transform duration-300 hover:-translate-y-0.5 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="label">{label}</span>
        {icon && <span className={`grid h-8 w-8 place-items-center rounded-[10px] ${chip}`}>{icon}</span>}
      </div>
      <div className="num mt-3 text-[26px] font-semibold leading-none tracking-[-0.03em] sm:text-[30px]">{value}</div>
      {hint && <div className="mt-2 text-[12px] leading-snug text-muted">{hint}</div>}
    </div>
  );
}

/** Small status dot + text, used for live indicators. */
export function Live({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-muted">
      <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-good/50 motion-reduce:hidden" /><span className="relative inline-flex h-2 w-2 rounded-full bg-good" /></span>
      {children}
    </span>
  );
}

/** Radial progress ring (SVG, no JS). */
export function Ring({ value, max, size = 120, stroke = 10, children, label }: { value: number; max: number; size?: number; stroke?: number; children?: React.ReactNode; label: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = max > 0 ? Math.max(0, Math.min(1, value / max)) : 1;
  const id = `ring-${size}-${Math.round(p * 1000)}`;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="progressbar" aria-label={label} aria-valuenow={Math.round(p * 100)} aria-valuemin={0} aria-valuemax={100}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5B2EFF" /><stop offset="1" stopColor="#9C7BFF" /></linearGradient></defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".09" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - p)} className="transition-[stroke-dashoffset] duration-1000 ease-out" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Designed empty state with an icon and a next step. */
export function EmptyState({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[18px] border border-dashed border-line/15 bg-card/30 px-6 py-10 text-center">
      {icon && <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-iris/40 text-[#2c1385]">{icon}</span>}
      <div className="text-[15px] font-semibold">{title}</div>
      {body && <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const money = (c: number) => fmt(c);
