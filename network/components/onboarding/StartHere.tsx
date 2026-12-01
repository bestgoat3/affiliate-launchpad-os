'use client';
import Link from '@/components/AppLink';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import VideoPlayer from './VideoPlayer';
import { TOUR_SCENES } from './scenes';
import { startTour } from './tour-bus';

interface Chapter { id: string; title: string; href: string }
interface Props {
  video: { mp4: string | null; vtt: string | null; poster: string | null };
  state: { videoPct: number; videoDone: boolean; tourDone: boolean; locked: boolean; daysLeft: number; chapters: string[]; coachingBooked: boolean };
  chapters: readonly Chapter[];
  coachingEnabled: boolean;
  actions: {
    recordProgress: (id: string, pct: number) => Promise<unknown>;
    markChapter: (id: string) => Promise<void>;
    skip: () => Promise<void>;
    dismiss: () => Promise<void>;
  };
}

/** Pinned for the first week: the platform-tour video, a chapter checklist, the interactive tour and the growth-call CTA. */
export default function StartHere({ video, state, chapters, coachingEnabled, actions }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const doneCount = chapters.filter((c) => state.chapters.includes(c.id)).length + (state.videoDone ? 1 : 0) + (state.tourDone ? 1 : 0);
  const total = chapters.length + 2;
  return (
    <section data-tour="start-here" aria-label="Start here" className="relative mb-6 overflow-hidden rounded-[28px] border border-white/70 bg-card/70 p-5 shadow-[0_1px_0_rgba(255,255,255,.75)_inset,0_30px_70px_-34px_rgba(14,11,26,.35)] backdrop-blur-2xl sm:p-7 [[data-theme=dark]_&]:border-white/[.07] [[data-theme=dark]_&]:bg-[rgb(27_23_44/.72)]">
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-iris/40 blur-[80px]" />
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="label">Start here · {state.daysLeft} {state.daysLeft === 1 ? 'day' : 'days'} left on this card</div>
          <h2 className="mt-2 text-[26px] font-semibold leading-tight tracking-[-0.03em] sm:text-[32px]">Your first week, <span className="pop">step by step.</span></h2>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right"><div className="num text-[22px] font-semibold leading-none">{doneCount}/{total}</div><div className="text-[11px] text-muted">done</div></div>
          <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden><circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth="5" /><circle cx="22" cy="22" r="18" fill="none" stroke="#5B2EFF" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(doneCount / total) * 113} 113`} transform="rotate(-90 22 22)" /></svg>
        </div>
      </div>
      <div className="relative mt-5 grid gap-5 lg:grid-cols-[1.35fr_1fr] [&>*]:min-w-0">
        <VideoPlayer id="platform-tour" title="Platform tour · 2 minutes" mp4={video.mp4} vtt={video.vtt} poster={video.poster} scenes={TOUR_SCENES}
          initialPct={state.videoPct} onProgress={actions.recordProgress} onComplete={() => router.refresh()} />
        <div className="flex flex-col">
          <ol className="space-y-1.5" aria-label="Chapters">
            {chapters.map((c, i) => {
              const done = state.chapters.includes(c.id);
              return (
                <li key={c.id}>
                  <Link href={c.href} onClick={() => { start(() => { actions.markChapter(c.id); }); }}
                    className="group flex min-h-[44px] items-center gap-3 rounded-2xl px-3 py-2 text-[14.5px] transition hover:bg-line/[.04]">
                    <span className={`num grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold ${done ? 'bg-aqua text-[#06463a]' : 'bg-line/10 text-muted'}`}>{done ? '✓' : i + 1}</span>
                    <span className={`flex-1 ${done ? 'text-muted line-through decoration-line/30' : ''}`}>{c.title}</span>
                    <span aria-hidden className="text-muted transition group-hover:translate-x-0.5">→</span>
                  </Link>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => startTour()} className="btn-dark btn-sm min-h-[44px]">{state.tourDone ? 'Retake the interactive tour' : 'Take the interactive tour'}</button>
            {coachingEnabled && <Link href="/app/coaching" className="btn-ghost btn-sm min-h-[44px]">{state.coachingBooked ? 'Your growth call' : 'Book a growth call'}</Link>}
          </div>
          <div className="mt-auto pt-4 text-[12.5px] text-muted">
            {state.locked
              ? <button type="button" disabled={pending} onClick={() => start(async () => { await actions.skip(); router.refresh(); })} className="min-h-[44px] underline decoration-line/30 underline-offset-4 hover:text-fg">Skip for now, I’ll explore on my own</button>
              : <button type="button" disabled={pending} onClick={() => start(async () => { await actions.dismiss(); router.refresh(); })} className="min-h-[44px] underline decoration-line/30 underline-offset-4 hover:text-fg">Hide this card</button>}
          </div>
        </div>
      </div>
    </section>
  );
}
