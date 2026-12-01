import Link from '@/components/AppLink';
import './flows.css';
import { Aurora, Logo } from '@/components/ui';
import { IconAlert, IconCheck, IconInfo } from './Icons';

/** Page frame for every creator-facing flow: quiet glass header, aurora backdrop, optional side panel. */
export function FlowFrame({ brandName, right, children, aside, width = 'md' }: {
  brandName: string; right?: React.ReactNode; children: React.ReactNode; aside?: React.ReactNode; width?: 'sm' | 'md' | 'lg';
}) {
  const max = width === 'sm' ? 'max-w-lg' : aside ? 'max-w-5xl' : width === 'lg' ? 'max-w-4xl' : 'max-w-2xl';
  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="sticky top-0 z-30 border-b border-line/[0.06] bg-pearl/70 backdrop-blur-xl supports-[backdrop-filter]:bg-pearl/55">
        <div className={`mx-auto flex h-16 ${max} items-center justify-between px-4 sm:px-6`}>
          <Logo name={brandName} />
          <div className="text-sm [&>a]:inline-flex [&>a]:min-h-[44px] [&>a]:items-center [&>a]:px-1">{right}</div>
        </div>
      </header>
      <main className={`mx-auto ${max} px-4 pb-24 pt-8 sm:px-6 sm:pt-12`}>
        {aside ? (
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12">
            <div className="min-w-0">{children}</div>
            <aside className="lg:pt-24">{aside}</aside>
          </div>
        ) : children}
      </main>
    </div>
  );
}

/** Eyebrow + display headline with one serif pop phrase + supporting line. */
export function FlowHeading({ eyebrow, children, sub }: { eyebrow?: React.ReactNode; children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="flow-rise">
      {eyebrow && <div className="label">{eyebrow}</div>}
      <h1 className="mt-3 text-balance text-[34px] font-semibold leading-[1.04] tracking-[-0.025em] sm:text-[48px]">{children}</h1>
      {sub && <p className="mt-4 max-w-xl text-pretty text-[17px] leading-relaxed text-muted">{sub}</p>}
    </div>
  );
}

/** Named, numbered step rail with a filled progress line. Pure server markup. */
export function Stepper({ steps, current, note }: { steps: string[]; current: number; note?: string }) {
  const pct = Math.round(((current - 1) / Math.max(1, steps.length - 1)) * 100);
  return (
    <nav aria-label="Application progress" className="mb-8">
      <div className="flex items-center justify-between text-[13px]">
        <span className="font-semibold">Step {current} <span className="text-muted">of {steps.length}</span></span>
        {note && <span className="text-muted">{note}</span>}
      </div>
      <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-line/[0.08]" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={current} aria-label={`Step ${current} of ${steps.length}`}>
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-uv to-[#8F72FF] transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${Math.max(6, pct)}%` }} />
      </div>
      <ol className="mt-4 hidden grid-cols-5 gap-2 sm:grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => {
          const n = i + 1; const done = n < current; const on = n === current;
          return (
            <li key={s} className={`flex items-center gap-2 text-[12.5px] ${on ? 'font-semibold text-fg' : done ? 'text-fg/80' : 'text-muted'}`} aria-current={on ? 'step' : undefined}>
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10.5px] font-bold ${done ? 'bg-ink text-pearl' : on ? 'bg-uv text-white shadow-[0_0_0_4px_rgb(91_46_255/0.14)]' : 'border border-line/20 text-muted'}`}>
                {done ? <IconCheck size={12} /> : n}
              </span>
              <span className="truncate">{s}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'success' | 'info'; children: React.ReactNode }) {
  const t = {
    error: 'border-[#f3c5bf] bg-[#fdf0ee] text-[#8a1f12]',
    success: 'border-aqua bg-aqua/40 text-[#05463a]',
    info: 'border-iris/60 bg-iris/20 text-[#2c1385]',
  }[tone];
  const Icon = tone === 'error' ? IconAlert : tone === 'success' ? IconCheck : IconInfo;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`mt-5 flex items-start gap-3 rounded-2xl border px-4 py-3 text-[14.5px] leading-snug ${t}`}>
      <Icon size={18} className="mt-0.5 shrink-0" /><div>{children}</div>
    </div>
  );
}

/** Premium form surface: glass with a hairline highlight. */
export function FlowCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`flow-card relative rounded-[24px] p-5 sm:p-8 ${className}`}>{children}</div>;
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="font-medium text-muted underline decoration-line/25 underline-offset-4 transition hover:text-fg hover:decoration-uv">{children}</Link>;
}
