'use client';
import { useEffect, useRef, useState } from 'react';
import type { Scene } from './scenes';

interface Props {
  id: string;
  title: string;
  mp4: string | null;
  vtt: string | null;
  poster: string | null;
  scenes: Scene[];
  initialPct?: number;
  onProgress?: (id: string, pct: number) => Promise<unknown>;   // server action, best effort
  onComplete?: () => void;                                       // fires once at >= 90%
}

const MARKS = [25, 50, 75, 90, 100];

/**
 * Plays /media/{id}.mp4 when it exists; otherwise runs a captioned storyboard of the same length so the flow
 * works before the real video is produced. Progress is reported at 25/50/75/90/100%.
 */
export default function VideoPlayer({ id, title, mp4, vtt, poster, scenes, initialPct = 0, onProgress, onComplete }: Props) {
  const sent = useRef(new Set<number>(MARKS.filter((m) => m <= initialPct)));
  const done = useRef(initialPct >= 90);
  const report = (pct: number) => {
    // One request for the highest new mark (a jump from 75% to 100% sends only 100): no overlapping saves.
    let top = 0;
    for (const m of MARKS) if (pct >= m && !sent.current.has(m)) { sent.current.add(m); top = m; }
    // 90% is "watched": save it as complete in that one request, so no save is still in flight a few seconds later
    // (for example while the creator answers the quiz that the watch just unlocked).
    if (top >= 90) { sent.current.add(100); top = 100; }
    if (top) onProgress?.(id, top).catch(() => undefined);
    if (pct >= 90 && !done.current) { done.current = true; onComplete?.(); }
  };
  useEffect(() => { if (initialPct >= 90) onComplete?.(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // Before the first full watch, the viewer cannot seek past the furthest point already played.
  const maxT = useRef(0);
  // The file is missing or will not play (404, unsupported codec, network): fall back to the storyboard instead of
  // a dead black player. Also checked on mount, for an error that happened before hydration attached onError.
  const [broken, setBroken] = useState(false);
  const vid = useRef<HTMLVideoElement | null>(null);
  useEffect(() => { const v = vid.current; if (v && (v.error || v.networkState === 3)) setBroken(true); }, []);
  if (mp4 && !broken) {
    return (
      <div className="overflow-hidden rounded-[20px] bg-ink ring-1 ring-white/10">
        <video ref={vid} onError={() => setBroken(true)} className="aspect-video w-full" controls playsInline preload="metadata" poster={poster ?? undefined} aria-label={title}
          onSeeking={(e) => { const v = e.currentTarget; if (!done.current && v.currentTime > maxT.current + 1) v.currentTime = maxT.current; }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (!done.current && v.currentTime > maxT.current + 2) { v.currentTime = maxT.current; return; }
            maxT.current = Math.max(maxT.current, v.currentTime);
            if (v.duration) report((maxT.current / v.duration) * 100);
          }}
          onEnded={(e) => { const v = e.currentTarget; if (done.current || !v.duration || maxT.current >= v.duration - 2) report(100); }}>
          <source src={mp4} type="video/mp4" onError={() => setBroken(true)} />
          {vtt && <track kind="captions" src={vtt} srcLang="en" label="English" default />}
        </video>
      </div>
    );
  }
  return <Storyboard title={title} scenes={scenes} report={report} alreadyDone={initialPct >= 90} />;
}

function Storyboard({ title, scenes, report, alreadyDone }: { title: string; scenes: Scene[]; report: (pct: number) => void; alreadyDone: boolean }) {
  const total = scenes.reduce((s, x) => s + x.ms, 0);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(alreadyDone ? total : 0);
  // Furthest point actually played. Until the first full watch, Next can only move within what was already seen.
  const [reached, setReached] = useState(alreadyDone ? total : 0);
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) { last.current = null; return; }
    let raf = 0;
    const tick = (t: number) => {
      // Take the frame delta now: the updater may run later (batched), after last.current has moved on,
      // which used to drop frames and play the storyboard at about half speed.
      const dt = last.current != null ? t - last.current : 0;
      last.current = t;
      if (dt > 0) setElapsed((e) => Math.min(total, e + dt));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, total]);

  useEffect(() => {
    setReached((r) => Math.max(r, elapsed));
    report((elapsed / total) * 100);
    if (elapsed >= total) setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, total]);

  let acc = 0; let idx = scenes.length - 1;
  for (let i = 0; i < scenes.length; i++) { if (elapsed < acc + scenes[i].ms) { idx = i; break; } acc += scenes[i].ms; }
  const s = scenes[idx];
  const sceneStart = scenes.slice(0, idx).reduce((x, y) => x + y.ms, 0);
  const startOf = (i: number) => scenes.slice(0, Math.max(0, Math.min(scenes.length - 1, i))).reduce((x, y) => x + y.ms, 0);
  const jump = (i: number) => { const at = startOf(i); if (at <= reached) setElapsed(at); };
  const finished = elapsed >= total;
  const canNext = idx === scenes.length - 1 ? reached >= total : startOf(idx + 1) <= reached;
  const tone = s.tone === 'do' ? 'bg-aqua/80 text-[#06463a]' : s.tone === 'dont' ? 'bg-peach/90 text-[#5f3200]' : 'bg-iris/60 text-[#2c1385]';

  return (
    <div className="relative overflow-hidden rounded-[20px] bg-ink text-pearl ring-1 ring-white/10" role="region" aria-label={title} aria-roledescription="video">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-uv/45 blur-[80px]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-28 left-6 h-64 w-64 rounded-full bg-iris/25 blur-[80px]" />
      <div className="relative flex min-h-[300px] flex-col justify-between gap-5 p-5 sm:aspect-video sm:min-h-0 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-label text-pearl/55">{title}</span>
          <span className="num text-[12px] text-pearl/55">{idx + 1} / {scenes.length}</span>
        </div>
        <div key={idx} className="max-w-xl motion-safe:animate-rise" aria-live="polite">
          <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-label ${tone}`}>{s.kicker}</span>
          <h3 className="mt-3 text-[24px] font-semibold leading-tight tracking-[-0.03em] sm:text-[34px]">{s.title}</h3>
          <p className="mt-2 text-[14.5px] leading-relaxed text-pearl/75 sm:text-[16px]">{s.body}</p>
        </div>
        <div>
          <div className="flex gap-1" aria-hidden>
            {scenes.map((x, i) => {
              const st = scenes.slice(0, i).reduce((a, b) => a + b.ms, 0);
              const f = Math.max(0, Math.min(1, (elapsed - st) / x.ms));
              return <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-pearl" style={{ width: `${f * 100}%` }} /></span>;
            })}
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button type="button" onClick={() => jump(idx - 1)} disabled={idx === 0} className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-pearl/80 disabled:opacity-30" aria-label="Previous">‹</button>
            <button type="button" onClick={() => { if (finished) { setElapsed(0); setPlaying(true); } else setPlaying((p) => !p); }}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-pearl px-5 text-[14px] font-semibold text-ink" aria-label={playing ? 'Pause' : finished ? 'Replay' : 'Play'}>
              {playing ? 'Pause' : finished ? 'Replay' : elapsed > 0 ? 'Resume' : 'Play'}
            </button>
            <button type="button" onClick={() => (idx === scenes.length - 1 ? setElapsed(total) : jump(idx + 1))} disabled={!canNext}
              title={canNext ? undefined : 'Watch this part first'} className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-pearl/80 disabled:opacity-30" aria-label="Next">›</button>
            <span className="ml-auto num text-[12px] text-pearl/55">{Math.round(sceneStart / 1000)}s / {Math.round(total / 1000)}s</span>
          </div>
        </div>
      </div>
    </div>
  );
}
