'use client';
import { useEffect } from 'react';

/** ?present=1: a clean, hands-free view for screen recordings. Hides floating widgets, the account email and staff links,
 * holds on the top for 2s, then glides to the bottom of the page. */
export default function PresentMode() {
  useEffect(() => {
    const qs = new URLSearchParams(location.search), mode = qs.get('present');
    if (mode !== '1' && mode !== 'still') return;
    const st = document.createElement('style');
    st.textContent = `body *{pointer-events:none!important} ::-webkit-scrollbar{display:none} html{scrollbar-width:none;scroll-behavior:auto!important}`;
    document.head.appendChild(st);
    document.querySelectorAll<HTMLElement>('body *').forEach((e) => {
      const t = (e.innerText || '').trim();
      if (e.children.length === 0 && t.includes('@')) e.style.visibility = 'hidden';
      if (e.tagName === 'A' && t === 'Admin') e.style.display = 'none';
      if (getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().top > innerHeight / 2) e.style.display = 'none';
    });
    window.scrollTo(0, 0);
    // still: jump to ?y= and stay there (for screenshots).
    if (mode === 'still') { const y = Number(qs.get('y')) || 0; const t = setTimeout(() => window.scrollTo(0, y), 300); return () => { clearTimeout(t); st.remove(); }; }
    let raf = 0;
    const timer = setTimeout(() => {
      const start = performance.now(), from = scrollY, to = document.documentElement.scrollHeight - innerHeight, dur = 2200;
      const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
      const step = (now: number) => { const k = Math.min(1, (now - start) / dur); scrollTo(0, from + (to - from) * ease(k)); if (k < 1) raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    }, 2400);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); st.remove(); };
  }, []);
  return null;
}
