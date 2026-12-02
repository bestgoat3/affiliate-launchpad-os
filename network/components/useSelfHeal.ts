'use client';
import { startTransition, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { HealLadder, HEAL_CONFIRM_MS } from '@/lib/self-heal';
import { reloadOnceForStaleDeploy } from './StaleDeployGuard';
import { reportGlitch } from './GlitchReporter';

const ladder = new HealLadder();

/**
 * Runs the error boundary's recovery ladder (lib/self-heal.ts) and returns whether the fallback should be shown.
 * While it returns false the boundary renders an empty placeholder: the retry happens before anyone sees an error.
 * `refresh` is null for the root (global-error) boundary, which has no router.
 */
export function useSelfHeal(error: Error & { digest?: string }, reset: () => void, withRouter = true): boolean {
  const router = useRouter();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const msg = `${error?.name ?? 'Error'}: ${error?.message ?? ''}${error?.digest ? ` (${error.digest})` : ''}`.slice(0, 400);
    if (reloadOnceForStaleDeploy(`${error?.name ?? ''} ${error?.message ?? ''}`)) return;
    const key = `${location.pathname}|${msg}`;
    const step = ladder.next(key);
    if (step === 'show') {
      console.error('[noblevant] page error', error?.digest ?? '', error);
      reportGlitch('unrecovered', msg);
      ladder.clear(key);
      setShow(true);
      return;
    }
    const n = ladder.count(key);
    const t = setTimeout(() => {
      if (step === 'refresh' && withRouter) startTransition(() => { router.refresh(); reset(); });
      else reset();
    }, 50);
    // Still error-free a few seconds after the retry: it healed. (If it failed again, the count moved on.)
    const confirm = setTimeout(() => {
      if (ladder.count(key) === n) { reportGlitch('self-healed', `${step}: ${msg}`); ladder.clear(key); }
    }, HEAL_CONFIRM_MS);
    return () => clearTimeout(t); // `confirm` must outlive this boundary unmounting after a successful reset
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
  return show;
}
