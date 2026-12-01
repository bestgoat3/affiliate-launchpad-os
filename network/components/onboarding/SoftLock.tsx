'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { startTour } from './tour-bus';

/**
 * Keeps the rest of the overview visible but softly locked until the creator watches the tour video, takes the
 * interactive tour, or skips. Encouraging, never a wall: one tap to skip.
 */
export default function SoftLock({ locked, skip, children }: { locked: boolean; skip: () => Promise<void>; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // Unlock as soon as the skip is saved, without waiting for the page refresh (which can be dropped right after a
  // redirect from another server action, leaving the lock on screen).
  const [skipped, setSkipped] = useState(false);
  if (!locked || skipped) return <>{children}</>;
  return (
    <div className="relative" data-testid="soft-lock">
      <div inert aria-hidden className="pointer-events-none select-none opacity-60 blur-[6px] saturate-50 transition motion-reduce:transition-none">{children}</div>
      <div className="absolute inset-x-0 top-6 z-10 flex justify-center px-2 sm:top-16">
        <div className="sticky top-24 w-full max-w-md rounded-[24px] border border-white/70 bg-card/90 p-6 text-center shadow-[0_30px_80px_-30px_rgba(14,11,26,.45)] backdrop-blur-2xl [[data-theme=dark]_&]:border-white/10 [[data-theme=dark]_&]:bg-[rgb(27_23_44/.92)]">
          <div className="label">Almost there</div>
          <h3 className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.02em]">Watch the 2-minute tour or take the interactive tour to unlock your dashboard.</h3>
          <p className="mt-2 text-sm text-muted">It shows you exactly where your links, stats and payouts live, so your first post earns.</p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <a href="#start-here" onClick={(e) => { e.preventDefault(); document.querySelector('[data-tour="start-here"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="btn-primary min-h-[44px]">Watch the tour</a>
            <button type="button" onClick={() => startTour()} className="btn-dark min-h-[44px]">Interactive tour</button>
          </div>
          <button type="button" disabled={pending} onClick={() => start(async () => { await skip(); setSkipped(true); router.refresh(); })} className="mt-3 min-h-[44px] text-[13px] text-muted underline decoration-line/30 underline-offset-4 hover:text-fg">Skip for now</button>
        </div>
      </div>
    </div>
  );
}
