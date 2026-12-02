/**
 * In-process stale-while-revalidate cache with a timeout, for data on public pages.
 *  - Fresh (younger than ttlMs): returned as is.
 *  - Stale: returned immediately; one background refresh replaces it when it succeeds.
 *  - Missing: loaded, waiting at most timeoutMs; on timeout or error the last good value is used if there is one,
 *    otherwise `fallback` (when given) or the error is thrown.
 * A slow or failing database therefore never makes a public page blank or slow once it has rendered once.
 * Per server instance (production runs one long-lived Node server).
 */
type Entry<T> = { value: T; at: number; refreshing?: Promise<void> };
const store = new Map<string, Entry<unknown>>();

export class SwrTimeout extends Error { constructor(key: string, ms: number) { super(`swr ${key}: no answer in ${ms}ms`); } }

function withTimeout<T>(p: Promise<T>, ms: number, key: string): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new SwrTimeout(key, ms)), ms); })]).finally(() => clearTimeout(t));
}

export async function swr<T>(key: string, load: () => Promise<T>, opts: { ttlMs: number; timeoutMs?: number; fallback?: () => T }): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 4000;
  const hit = store.get(key) as Entry<T> | undefined;
  const now = Date.now();
  if (hit && now - hit.at < opts.ttlMs) return hit.value;
  if (hit) {
    if (!hit.refreshing) {
      hit.refreshing = withTimeout(load(), Math.max(timeoutMs, 15000), key)
        .then((value) => { store.set(key, { value, at: Date.now() }); })
        .catch(() => { hit.refreshing = undefined; hit.at = Date.now() - opts.ttlMs + Math.min(opts.ttlMs, 10_000); });
    }
    return hit.value;
  }
  try {
    const value = await withTimeout(load(), timeoutMs, key);
    store.set(key, { value, at: Date.now() });
    return value;
  } catch (e) {
    const late = store.get(key) as Entry<T> | undefined; // filled by a concurrent request meanwhile
    if (late) return late.value;
    if (opts.fallback) return opts.fallback();
    throw e;
  }
}

/** Drops cached values (all, or those whose key starts with `prefix`), e.g. after an admin edits settings. */
export function swrInvalidate(prefix = ''): void {
  for (const k of [...store.keys()]) if (k.startsWith(prefix)) store.delete(k);
}

/**
 * Always loads fresh, but if the load fails or takes longer than timeoutMs, answers with the last good value for
 * this key (when there is one). For per-visit data that must be current (creator pages) yet must not go blank or
 * error out because the database had a slow moment.
 */
export async function withLastGood<T>(key: string, load: () => Promise<T>, timeoutMs = 4000): Promise<T> {
  try {
    const value = await withTimeout(load(), timeoutMs, key);
    if (store.size > 5000) store.clear();
    store.set(key, { value, at: Date.now() });
    return value;
  } catch (e) {
    const hit = store.get(key) as Entry<T> | undefined;
    if (hit) return hit.value;
    throw e;
  }
}
