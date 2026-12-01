'use client';
import { useEffect } from 'react';
import { reloadOnceForStaleDeploy } from './StaleDeployGuard';

/** Branded replacement for Next's bare "Application error" screen. Used by every error.tsx boundary. */
export default function ErrorScreen({ error, reset, home = '/' }: { error: Error & { digest?: string }; reset: () => void; home?: string }) {
  useEffect(() => {
    console.error('[noblevant] page error', error?.digest ?? '', error);
    reloadOnceForStaleDeploy(`${error?.name ?? ''} ${error?.message ?? ''}`);
  }, [error]);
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
