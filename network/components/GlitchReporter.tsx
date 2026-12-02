'use client';

/**
 * Real-visitor glitch reporting: uncaught errors, unhandled rejections, React hydration/recoverable errors
 * (Next reports them with reportError / console.error, since onRecoverableError is not exposed), CLS > 0.1
 * and LCP > 4 s. Batched to POST /api/client-error with sendBeacon, at most 5 reports per page view.
 * Errors whose stack is not from this site (browser extensions, injected scripts) are ignored, and so are
 * failed images (resource errors never reach these listeners).
 *
 * Installed when this module is evaluated, i.e. before hydration starts, so hydration errors (reported
 * during React's commit, before any effect runs) are caught. Rendering it only keeps the module in the bundle.
 */
const REACT = /Minified React error #4\d\d|Hydration|hydrat/;
type W = typeof window & { __nbGlitch?: (kind: string, msg: string) => void };
/** Reports one event (e.g. 'self-healed' / 'unrecovered' from the error boundaries). No-op on the server. */
export function reportGlitch(kind: string, msg: string): void {
  if (typeof window !== 'undefined') (window as W).__nbGlitch?.(kind, msg);
}
function install() {
  const w = window as W;
  if (w.__nbGlitch || !navigator.sendBeacon) return;
  let sent = 0, cls = 0, lcp = 0, timer = 0, vitalsDone = false;
  const queue: { kind: string; msg: string }[] = [], seen = new Set<string>();
  const flush = () => {
    clearTimeout(timer);
    if (!queue.length) return;
    const ua = navigator.userAgent.replace(/^Mozilla\/5\.0 \(|\) AppleWebKit.*?(Version|Chrome|Firefox|Edg)/g, '$1').slice(0, 120);
    const path = location.pathname, ts = Date.now();
    navigator.sendBeacon('/api/client-error', JSON.stringify(queue.splice(0).map((r) => ({ ...r, path, ua, ts }))));
  };
  const add = (kind: string, msg: string) => {
    msg = msg.slice(0, 500);
    if (kind === 'error' && REACT.test(msg)) kind = 'react';
    if (sent >= 5 || seen.has(kind + msg)) return;
    seen.add(kind + msg); sent++; queue.push({ kind, msg });
    clearTimeout(timer); timer = window.setTimeout(flush, 2000);
  };
  w.__nbGlitch = add;
  // Ours: no stack, or a stack from this origin with no extension frames.
  const ours = (s?: string) => !s || (s.includes(location.origin) && !/-extension:/.test(s));
  addEventListener('error', (e) => {
    if (e.error ? ours(e.error.stack) : e.filename?.startsWith(location.origin)) add('error', e.message || String(e.error));
  });
  addEventListener('unhandledrejection', (e) => { const r = e.reason; if (ours(r?.stack)) add('rejection', String(r?.message ?? r)); });
  const ce = console.error;
  console.error = (...a: unknown[]) => {
    const m = a.map((x) => (x instanceof Error ? x.message : String(x))).join(' ');
    if (REACT.test(m)) add('react', m);
    ce.apply(console, a);
  };
  const watch = (type: string, f: (e: any) => void) => {
    try { new PerformanceObserver((l) => l.getEntries().forEach(f)).observe({ type, buffered: true }); } catch { /* unsupported (Safari: no layout-shift) */ }
  };
  watch('layout-shift', (e) => { if (!e.hadRecentInput) cls += e.value; });
  watch('largest-contentful-paint', (e) => { lcp = e.startTime; });
  const leave = () => {
    if (!vitalsDone) {
      vitalsDone = true;
      if (cls > 0.1) add('cls', `CLS ${cls.toFixed(3)}`);
      if (lcp > 4000) add('lcp', `LCP ${Math.round(lcp)}ms`);
    }
    flush();
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave(); });
  addEventListener('pagehide', leave);
}
if (typeof window !== 'undefined') install();

export default function GlitchReporter() {
  return null;
}
