'use client';
import { useEffect, useRef, useState } from 'react';

/** Animated number (cents or plain). Renders the final value on the server and for reduced-motion users. */
export default function CountUp({ value, money = false, cents = false, duration = 1100, className = '' }:
  { value: number; money?: boolean; cents?: boolean; duration?: number; className?: string }) {
  const format = (n: number) => {
    if (!money) return Math.round(n).toLocaleString('en-US');
    const showCents = cents || (Math.round(n) % 100 !== 0 && n === value);
    const v = n / 100;
    return (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: showCents ? 2 : 0, maximumFractionDigits: showCents ? 2 : 0 });
  };
  const [shown, setShown] = useState(value);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) { setShown(value); return; }
    started.current = true;
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches || value === 0) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      setShown(value * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setShown(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <span className={`num ${className}`} aria-label={format(value)}><span aria-hidden="true">{format(shown)}</span></span>;
}
