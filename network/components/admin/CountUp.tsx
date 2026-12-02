'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { useIsHydrating, mayCountFromZero } from '@/lib/count-up';

const money = (c: number) => (c < 0 ? '-' : '') + '$' + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: Math.abs(c) % 100 ? 2 : 0, maximumFractionDigits: 2 });

/** Counts up to the real value once on mount (ease-out, ~0.9s). Server renders the final value; reduced motion skips the animation. */
export default function CountUp({ value, kind = 'int' }: { value: number; kind?: 'int' | 'money' }) {
  const [v, setV] = useState(value);
  const done = useRef(false);
  const fromServer = useRef(useIsHydrating()).current;
  // Layout effect: on a client mount the 0 is set before the first paint (no flash of the final value).
  useLayoutEffect(() => {
    if (done.current) return;
    done.current = true;
    if (!mayCountFromZero(fromServer) || value === 0) return;
    const start = performance.now(), dur = 900;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      setV(Math.round(value * e));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setV(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span aria-label={kind === 'money' ? money(value) : value.toLocaleString('en-US')}>{kind === 'money' ? money(v) : v.toLocaleString('en-US')}</span>;
}
