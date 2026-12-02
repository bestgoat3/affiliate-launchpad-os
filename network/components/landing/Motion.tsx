'use client';
import { useEffect, useRef, useState } from 'react';
import { mayCountFromZero } from '@/lib/count-up';

/**
 * Fades/rises children into view once. Visible immediately when reduced motion is on or IO is unavailable.
 * `instant` (above the fold): a pure CSS entrance that starts with the first paint, so the hero never waits for
 * JavaScript (on a slow phone the hero used to stay invisible until the JS bundle had loaded and hydrated).
 * Below the fold, the landing page's inline RevealScript observes `.reveal` elements before hydration too.
 */
export function Reveal({ children, className = '', delay = 0, as: Tag = 'div', instant = false }: { children: React.ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'li' | 'article'; instant?: boolean }) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || instant) return;
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.classList.add('in'); return; }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { el.classList.add('in'); io.disconnect(); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const C = Tag as any;
  if (instant) return <C className={`reveal-now ${className}`} style={delay ? { animationDelay: `${delay}ms` } : undefined}>{children}</C>;
  return <C ref={ref} className={`reveal ${className}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>{children}</C>;
}

/**
 * Inline (pre-hydration) reveal for every `.reveal` on the page: starts observing while the HTML is still parsing,
 * so sections below the fold appear as they scroll in even before the JS bundle has arrived on a slow connection.
 * Reveal's own effect adds the same class later (idempotent). Render once, after the content.
 */
export function RevealScript() {
  const js = `(function(){var d=document,m=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,L=d.querySelectorAll('.reveal:not(.in)');if(m||!window.IntersectionObserver){for(var i=0;i<L.length;i++)L[i].classList.add('in');return}var o=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');o.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px',threshold:0.08});for(var j=0;j<L.length;j++)o.observe(L[j])})()`;
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}

/** Counts up to `to` when scrolled into view. Server-rendered with the final value so no layout shift or empty state. */
export function CountUp({ to, prefix = '', suffix = '', duration = 1400, decimals = 0, className = '' }: { to: number; prefix?: string; suffix?: string; duration?: number; decimals?: number; className?: string }) {
  const [v, setV] = useState(to);
  const ref = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') return;
    let raf = 0, first = true;
    const io = new IntersectionObserver(([e]) => {
      // Already on screen when the page hydrated: if the visitor has been reading the final number for a while
      // (slow phone, late hydration), never snap it back to 0; that was a visible flash on the hero. Within
      // 200 ms of first paint the hero is still fading in, so the count-up plays as designed.
      if (first && e.isIntersecting && !mayCountFromZero(true)) { io.disconnect(); return; }
      first = false;
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / duration);
        setV(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      setV(0);
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, duration]);
  const shown = v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return <span ref={ref} className={className}>{prefix}{shown}{suffix}</span>;
}
