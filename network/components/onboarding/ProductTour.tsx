'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { TOUR_KEY } from './tour-bus';

interface Step { path: string; selectors: string[]; title: string; body: string }

// Real elements, found by data-tour attribute first, with sensible fallbacks so the tour never dead-ends.
export const TOUR_STEPS: Step[] = [
  { path: '/app', selectors: ['[data-tour="earnings"]', 'main h1'], title: 'Your earnings', body: 'Your net share, already after everything. Today’s revenue posts tomorrow morning, matched to the network’s report.' },
  { path: '/app', selectors: ['[data-tour="start-here"]', 'main h1'], title: 'Start here', body: 'Your first-week checklist and the 2-minute platform video live here for 7 days.' },
  { path: '/app/offers', selectors: ['[data-tour="offers"]', 'main input[type="search"]', 'main h1'], title: 'Pick your offers', body: 'Each card shows what you earn per approval and an estimate per 1,000 clicks. Open one to copy its link.' },
  { path: '/app/links', selectors: ['[data-tour="link-builder"]', 'main form', 'main h1'], title: 'Your tracked links', body: 'Make a sub-link for every place you post (bio, story, YouTube, email). Each one is tracked on its own.' },
  { path: '/app/links', selectors: ['[data-tour="creator-page"]', '#creator-page', 'main h1'], title: 'Your creator page', body: 'One page with your photo, handles and offers. Perfect for your bio link.' },
  { path: '/app/stats', selectors: ['[data-tour="sources"]', 'main h1'], title: 'Read your numbers', body: 'Clicks show up live, with the app they came from. Double down on what converts.' },
  { path: '/app/payouts', selectors: ['[data-tour="payouts"]', 'main h1'], title: 'How you get paid', body: 'Pending, approved, paid. Every conversion and payout is listed here.' },
  { path: '/app/payouts', selectors: ['[data-tour="help"]'], title: 'Help is one tap away', body: 'Restart this tour, rewatch the video or book a 1:1 growth call from this button anytime.' },
];

type Saved = { active: boolean; step: number };
const read = (): Saved => { try { return JSON.parse(localStorage.getItem(TOUR_KEY) ?? '') as Saved; } catch { return { active: false, step: 0 }; } };
const write = (s: Saved) => { try { localStorage.setItem(TOUR_KEY, JSON.stringify(s)); } catch { /* ignore */ } };

export default function ProductTour({ onComplete }: { onComplete: () => Promise<void> }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<Saved>({ active: false, step: 0 });
  const [rect, setRect] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const step = TOUR_STEPS[state.step];

  useEffect(() => {
    setState(read());
    const onStart = () => setState({ active: true, step: 0 });
    window.addEventListener('nb:tour:start', onStart);
    if (new URLSearchParams(window.location.search).get('tour') === '1') { write({ active: true, step: 0 }); setState({ active: true, step: 0 }); }
    return () => window.removeEventListener('nb:tour:start', onStart);
  }, []);

  const go = useCallback((n: number) => {
    if (n >= TOUR_STEPS.length) {
      write({ active: false, step: 0 }); setState({ active: false, step: 0 }); setRect(null);
      onComplete().then(() => router.refresh()).catch(() => undefined);
      return;
    }
    const s = { active: true, step: Math.max(0, n) }; write(s); setState(s); setRect(null);
  }, [onComplete, router]);
  const close = useCallback(() => { write({ active: false, step: state.step }); setState((s) => ({ ...s, active: false })); setRect(null); }, [state.step]);

  // Navigate to the step's page, then find its element (poll briefly while the page renders).
  useEffect(() => {
    if (!state.active || !step) return;
    if (pathname !== step.path) { router.push(step.path); return; }
    let tries = 0; let timer: ReturnType<typeof setTimeout>;
    const find = () => {
      const el = step.selectors.map((sel) => document.querySelector(sel) as HTMLElement | null).find((e) => e && e.getClientRects().length);
      if (el) { el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); timer = setTimeout(() => setRect(el.getBoundingClientRect()), 250); return; }
      if (tries++ < 20) timer = setTimeout(find, 100); else setRect(null);
    };
    find();
    return () => clearTimeout(timer);
  }, [state.active, state.step, pathname, step, router]);

  useEffect(() => {
    if (!state.active) return;
    const upd = () => {
      const el = step?.selectors.map((sel) => document.querySelector(sel) as HTMLElement | null).find((e) => e && e.getClientRects().length);
      if (el) setRect(el.getBoundingClientRect());
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') go(state.step + 1);
      else if (e.key === 'ArrowLeft' && state.step > 0) go(state.step - 1);
    };
    window.addEventListener('resize', upd); window.addEventListener('scroll', upd, { passive: true }); window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('resize', upd); window.removeEventListener('scroll', upd); window.removeEventListener('keydown', onKey); };
  }, [state.active, state.step, step, go, close]);

  useLayoutEffect(() => { if (state.active) card.current?.focus(); }, [state.active, state.step, rect]);

  if (!state.active || !step || pathname !== step.path) return null;
  const pad = 8;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const below = rect ? rect.bottom + 220 < vh : true;
  const cardStyle: React.CSSProperties = rect
    ? { top: below ? Math.min(vh - 240, rect.bottom + pad + 10) : Math.max(12, rect.top - pad - 230), left: Math.max(12, Math.min(vw - 352, rect.left)) }
    : { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="tour-title" data-testid="product-tour">
      {rect
        ? <div aria-hidden className="pointer-events-none fixed rounded-[18px] ring-2 ring-iris transition-all duration-300 motion-reduce:transition-none"
            style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: '0 0 0 9999px rgba(14,11,26,.55)' }} />
        : <div aria-hidden className="fixed inset-0 bg-[rgba(14,11,26,.55)]" />}
      <div ref={card} tabIndex={-1} style={cardStyle}
        className="fixed w-[min(340px,calc(100vw-24px))] rounded-[20px] border border-white/70 bg-card p-5 text-fg shadow-[0_30px_80px_-20px_rgba(14,11,26,.6)] outline-none motion-safe:animate-rise [[data-theme=dark]_&]:border-white/10 [[data-theme=dark]_&]:bg-[rgb(27_23_44)]">
        <div className="flex items-center justify-between gap-2"><span className="label">Tour · {state.step + 1} of {TOUR_STEPS.length}</span>
          <button type="button" onClick={close} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-line/[.06]" aria-label="Close tour">✕</button></div>
        <h3 id="tour-title" className="mt-1.5 text-[18px] font-semibold tracking-[-0.01em]">{step.title}</h3>
        <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{step.body}</p>
        <div className="mt-4 flex items-center gap-2">
          <div className="flex flex-1 gap-1" aria-hidden>{TOUR_STEPS.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= state.step ? 'bg-uv' : 'bg-line/15'}`} />)}</div>
          {state.step > 0 && <button type="button" onClick={() => go(state.step - 1)} className="btn-ghost btn-sm min-h-[40px]">Back</button>}
          <button type="button" onClick={() => go(state.step + 1)} className="btn-primary btn-sm min-h-[40px]">{state.step + 1 === TOUR_STEPS.length ? 'Finish' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
