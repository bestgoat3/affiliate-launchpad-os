'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Horizontal tab strip for phones that keeps the current page's tab in view.
 * Without it, tabs near the end (Coaching, Audit log...) sit off-screen and the
 * owner can't see which page they're on.
 */
export default function ActiveTabScroller({ className, label, children }: { className: string; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const path = usePathname();
  useEffect(() => {
    const nav = ref.current;
    const a = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !a) return;
    const left = a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, left), behavior: 'auto' });
  }, [path]);
  return <nav ref={ref} aria-label={label} className={className}>{children}</nav>;
}
