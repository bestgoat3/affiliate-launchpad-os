/**
 * Self-healing decisions for the error boundaries (components/ErrorScreen.tsx, app/global-error.tsx) and the
 * stale-deploy reload guard (components/StaleDeployGuard.tsx). Pure functions so they are unit-tested.
 */

/** Messages that mean "this tab runs an older build than the server": fixed by loading the current build. */
export const STALE_DEPLOY = /ChunkLoadError|Loading chunk [\w-]+ failed|Loading CSS chunk|Unable to preload CSS|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading failed for the module|Failed to find Server Action|Server Action .* was not found|server reference/i;

export const STALE_RELOAD_KEY = 'nv-stale-reload';
export const STALE_RELOAD_WINDOW_MS = 30_000;

type Store = Pick<Storage, 'getItem' | 'setItem'> | null;

/**
 * Whether to hard-reload for this error message. At most once per 30 s (sessionStorage), so a build that is really
 * broken shows the error screen instead of reloading in a loop. Records the attempt when it says yes.
 */
export function shouldReloadForStaleDeploy(message: string, store: Store, now = Date.now()): boolean {
  if (!STALE_DEPLOY.test(message)) return false;
  try {
    const last = Number(store?.getItem(STALE_RELOAD_KEY) ?? 0);
    if (now - last < STALE_RELOAD_WINDOW_MS) return false;
    store?.setItem(STALE_RELOAD_KEY, String(now));
  } catch { /* storage blocked: still reload once (the caller's page-life guard applies) */ }
  return true;
}

/**
 * Error boundary recovery ladder, per error (page path + message) within HEAL_WINDOW_MS:
 *  1st time: 'retry'   -> reset() after ~50 ms (re-render the segment on the client; fixes one-off render races)
 *  2nd time: 'refresh' -> router.refresh() + reset() (fetch the server components again)
 *  then:     'show'    -> the calm branded fallback with a retry button
 * Nothing is drawn during the first two steps, so a glitch that heals is never seen.
 */
export type HealStep = 'retry' | 'refresh' | 'show';
export const HEAL_WINDOW_MS = 15_000;
/** How long a retried page must stay error-free before it counts as healed. */
export const HEAL_CONFIRM_MS = 3_000;

export class HealLadder {
  private attempts = new Map<string, { n: number; at: number }>();
  next(key: string, now = Date.now()): HealStep {
    const a = this.attempts.get(key);
    const n = a && now - a.at < HEAL_WINDOW_MS ? a.n + 1 : 1;
    this.attempts.set(key, { n, at: now });
    return n === 1 ? 'retry' : n === 2 ? 'refresh' : 'show';
  }
  /** Attempts recorded for key (0 once it has expired or been cleared). */
  count(key: string, now = Date.now()): number {
    const a = this.attempts.get(key);
    return a && now - a.at < HEAL_WINDOW_MS ? a.n : 0;
  }
  clear(key: string): void { this.attempts.delete(key); }
}
