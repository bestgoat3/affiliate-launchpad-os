'use client';
import { useSelfHeal } from './useSelfHeal';

/**
 * Branded replacement for Next's bare "Application error" screen. Used by every error.tsx boundary.
 * It first heals silently (retry, then refresh: see lib/self-heal.ts); the fallback only shows if both fail.
 */
export default function ErrorScreen({ error, reset, home = '/' }: { error: Error & { digest?: string }; reset: () => void; home?: string }) {
  const show = useSelfHeal(error, reset);
  // Same footprint as the fallback, empty: no flash and no layout jump while the retry runs.
  if (!show) return <div className="min-h-[70vh]" aria-busy="true" />;
  return (
    <div className="grid min-h-[70vh] place-items-center px-4 py-16">
      <div className="w-full max-w-md rounded-[24px] border border-white/70 bg-card/70 p-8 text-center shadow-glass backdrop-blur-xl">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-iris/40 text-uv" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M12 8v5M12 16.5v.5" /><circle cx="12" cy="12" r="9" /></svg>
        </div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted">This page hit a snag while loading. Reloading usually fixes it. Your data is safe.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => window.location.reload()} className="btn-primary">Reload</button>
          <button type="button" onClick={() => reset()} className="btn-ghost">Try again</button>
          <a href={home} className="btn-ghost">Go home</a>
        </div>
        {error?.digest && <p className="mt-5 font-mono text-[11px] text-muted">Ref {error.digest}</p>}
      </div>
    </div>
  );
}
