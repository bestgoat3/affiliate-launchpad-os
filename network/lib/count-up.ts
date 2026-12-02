'use client';
import { useSyncExternalStore } from 'react';

const noop = () => () => {};
/** True while this render is hydrating server HTML, false for a component mounted on the client. */
export function useIsHydrating(): boolean {
  return useSyncExternalStore(noop, () => false, () => true);
}

/**
 * Count-up animations restart from 0. That is fine for a number that just mounted, but a number the server already
 * painted must not snap back to 0 once the visitor has been reading it (on a slow phone, hydration lands a second or
 * more after first paint: "$8,412" -> "$0" -> counting was a visible glitch). Allow it only within 200 ms of first paint.
 */
export function mayCountFromZero(fromServer: boolean): boolean {
  if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (!fromServer) return true;
  const fcp = performance.getEntriesByName?.('first-contentful-paint')[0];
  return !!fcp && performance.now() - fcp.startTime < 200;
}
