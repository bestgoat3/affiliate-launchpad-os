'use client';
import { useEffect } from 'react';
import { shouldReloadForStaleDeploy } from '@/lib/self-heal';

// After a redeploy, a tab that was opened on the previous build can request JS chunks or call
// Server Actions that no longer exist. Next.js then shows a bare "Application error". These
// errors are fixed by loading the current build, so reload once (guarded against loops).
export { STALE_DEPLOY } from '@/lib/self-heal';

let reloading = false;
/** Hard-reloads once (sessionStorage guard against loops) when the message means the tab runs an older build. */
export function reloadOnceForStaleDeploy(message: string): boolean {
  if (reloading) return true;
  let store: Storage | null = null;
  try { store = window.sessionStorage; } catch { /* blocked */ }
  if (!shouldReloadForStaleDeploy(message, store)) return false;
  reloading = true;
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
