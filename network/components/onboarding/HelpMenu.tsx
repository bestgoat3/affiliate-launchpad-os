'use client';
import Link from '@/components/AppLink';
import { useEffect, useRef, useState } from 'react';
import { startTour } from './tour-bus';

/** Floating help button next to the notification bell: restart tour, rewatch video, book a growth call, rules. */
export default function HelpMenu({ coaching }: { coaching: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  const item = 'flex min-h-[44px] w-full items-center rounded-xl px-3 text-left text-[14px] hover:bg-line/[.05]';
  return (
    <div ref={ref} className="fixed bottom-5 right-20 z-40">
      {open && (
        <div role="menu" className="absolute bottom-14 right-0 w-60 rounded-2xl border border-white/70 bg-card/95 p-1.5 shadow-[0_24px_60px_-20px_rgba(14,11,26,.5)] backdrop-blur-xl motion-safe:animate-rise [[data-theme=dark]_&]:border-white/10 [[data-theme=dark]_&]:bg-[rgb(27_23_44/.95)]">
          <button role="menuitem" type="button" className={item} onClick={() => { setOpen(false); startTour(); }}>Restart the tour</button>
          <Link role="menuitem" className={item} href="/app#start-here" onClick={() => setOpen(false)}>Platform video</Link>
          {coaching && <Link role="menuitem" className={item} href="/app/coaching" onClick={() => setOpen(false)}>Book a 1:1 growth call</Link>}
          <Link role="menuitem" className={item} href="/legal/ftc-guide" onClick={() => setOpen(false)}>Disclosure guide</Link>
        </div>
      )}
      <button type="button" data-tour="help" aria-haspopup="menu" aria-expanded={open} aria-label="Help" onClick={() => setOpen((o) => !o)}
        className="grid h-12 w-12 place-items-center rounded-full border border-white/60 bg-card/80 text-[18px] font-semibold text-fg shadow-[0_18px_40px_-16px_rgba(14,11,26,.45)] backdrop-blur-xl transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-uv [[data-theme=dark]_&]:border-white/10">?</button>
    </div>
  );
}
