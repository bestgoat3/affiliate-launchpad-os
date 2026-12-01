'use client';
import { useEffect } from 'react';

// After a redeploy, a tab that was opened on the previous build can request JS chunks or call
// Server Actions that no longer exist. Next.js then shows a bare "Application error". These
// errors are fixed by loading the current build, so reload once (guarded against loops).
export const STALE_DEPLOY = /ChunkLoadError|Loading chunk [\w-]+ failed|Loading CSS chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to find Server Action|Server Action .* was not found|server reference/i;

const KEY = 'nv-stale-reload';

export function reloadOnceForStaleDeploy(message: string): boolean {
  if (!STALE_DEPLOY.test(message)) return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 30_000) return false; // already tried recently: show the error UI instead
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { /* storage blocked: still reload once per page life */ }
  window.location.reload();
  return true;
}

export default function StaleDeployGuard() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => { reloadOnceForStaleDeploy(String(e.message ?? e.error?.message ?? '')); };
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as { message?: string; name?: string } | string | undefined;
      reloadOnceForStaleDeploy(typeof r === 'string' ? r : `${r?.name ?? ''} ${r?.message ?? ''}`);
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRejection); };
  }, []);
  return null;
}
