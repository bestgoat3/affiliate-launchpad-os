'use client';
import { useState } from 'react';
import VideoPlayer from './VideoPlayer';
import { RULES_SCENES } from './scenes';

interface Q { q: string; options: string[]; a: number; why: string; topic: string }
interface Props {
  questions: Q[];
  video: { mp4: string | null; vtt: string | null; poster: string | null; pct: number };
  action: (fd: FormData) => void | Promise<void>;
  recordProgress: (id: string, pct: number) => Promise<unknown>;
  lastScore?: number | null;
}

/**
 * 30-second rules video → one question per screen with instant feedback → summary → submit.
 * The server re-grades the submitted answers; the client feedback is only there to teach.
 */
export default function QuizFlow({ questions, video, action, recordProgress, lastScore }: Props) {
  const [stage, setStage] = useState<'video' | 'quiz' | 'done'>(video.pct >= 90 ? 'quiz' : 'video');
  const [watched, setWatched] = useState(video.pct >= 90);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [firstTry, setFirstTry] = useState<boolean[]>([]);
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const q = questions[i];
  const checked = pick != null;
  const right = checked && pick === q.a;

  const choose = (oi: number) => {
    if (right) return;
    setPick(oi);
    if (tries === 0) setFirstTry((f) => { const n = [...f]; n[i] = oi === q.a; return n; });
    setTries((t) => t + 1);
    if (oi === q.a) setAnswers((a) => { const n = [...a]; n[i] = oi; return n; });
  };
  const next = () => {
    if (i + 1 < questions.length) { setI(i + 1); setPick(null); setTries(0); } else setStage('done');
  };
  const score = firstTry.filter(Boolean).length;

  if (stage === 'video') {
    return (
      <div className="space-y-4" data-testid="rules-video">
        <p className="text-[15px] text-muted">Watch this 30-second rundown first. It covers everything the check asks.</p>
        <VideoPlayer id="rules-30s" title="What you can and can’t do" mp4={video.mp4} vtt={video.vtt} poster={video.poster} scenes={RULES_SCENES}
          initialPct={video.pct} onProgress={recordProgress} onComplete={() => setWatched(true)} />
        <button type="button" className="btn-primary h-12 w-full sm:w-auto sm:px-8" disabled={!watched} onClick={() => setStage('quiz')}>
          {watched ? 'Start the check' : 'Watch to continue'}
        </button>
      </div>
    );
  }

  if (stage === 'done') {
    return (
      <form action={action} onSubmit={() => setBusy(true)} className="space-y-5" data-testid="quiz-summary">
        <div className="relative overflow-hidden rounded-[22px] bg-ink p-6 text-pearl">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-uv/45 blur-[70px]" />
          <div className="relative">
            <div className="text-[11px] font-semibold uppercase tracking-label text-pearl/55">Compliance check complete</div>
            <div className="mt-2 text-[44px] font-semibold leading-none tracking-[-0.04em]"><span className="num">{score}</span><span className="text-pearl/50">/{questions.length}</span></div>
            <p className="mt-2 text-sm text-pearl/70">{score === questions.length ? 'Perfect on the first try. You know the rules better than most.' : 'Right on the first try. You fixed the rest, and that’s what counts.'}</p>
          </div>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {questions.map((x, k) => (
            <li key={k} className="flex items-center gap-2 rounded-xl border border-line/10 bg-card/70 px-3 py-2.5 text-sm">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${firstTry[k] ? 'bg-aqua text-[#06463a]' : 'bg-peach text-[#5f3200]'}`}>{firstTry[k] ? '✓' : '↺'}</span>
              {x.topic}
            </li>
          ))}
        </ul>
        {questions.map((_, k) => <input key={k} type="hidden" name={`q${k}`} value={answers[k] ?? ''} />)}
        <input type="hidden" name="first_try" value={score} />
        <button className="btn-primary h-12 w-full sm:w-auto sm:px-8" disabled={busy} aria-busy={busy}>{busy ? 'Saving…' : 'Check my answers'}</button>
      </form>
    );
  }

  return (
    <div className="space-y-5" data-testid="quiz-question">
      {lastScore != null && i === 0 && !checked && <p role="alert" className="rounded-xl bg-peach/60 px-4 py-3 text-sm">Last time you got {lastScore} of {questions.length}. Take it one question at a time.</p>}
      <div className="flex items-center justify-between gap-3">
        <span className="label">Question {i + 1} of {questions.length} · {q.topic}</span>
        <span className="num text-xs text-muted">{Math.round((i / questions.length) * 100)}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line/10" role="progressbar" aria-valuenow={i} aria-valuemin={0} aria-valuemax={questions.length} aria-label="Quiz progress">
        <div className="h-full rounded-full bg-uv transition-all duration-500 motion-reduce:transition-none" style={{ width: `${((i + (right ? 1 : 0)) / questions.length) * 100}%` }} />
      </div>
      <h3 key={i} className="text-[21px] font-semibold leading-snug tracking-[-0.02em] motion-safe:animate-rise sm:text-[24px]">{q.q}</h3>
      <div className="space-y-2.5" role="radiogroup" aria-label={q.q}>
        {q.options.map((op, oi) => {
          const isPick = pick === oi;
          const state = !isPick ? '' : oi === q.a ? 'border-[#1f9d7a] bg-aqua/50' : 'border-[#d1495b] bg-[#fde2df]';
          return (
            <button key={oi} type="button" role="radio" aria-checked={isPick} name={`q${i}`} value={oi} onClick={() => choose(oi)} disabled={right && !isPick}
              className={`flex w-full items-start gap-3 rounded-2xl border border-line/12 bg-card/80 px-4 py-3.5 text-left text-[15px] leading-snug transition duration-150 hover:border-uv/50 disabled:opacity-50 motion-reduce:transition-none ${state}`}>
              <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[12px] font-semibold ${isPick ? 'border-transparent bg-ink text-pearl' : 'border-line/20 text-muted'}`}>{String.fromCharCode(65 + oi)}</span>
              <span>{op}</span>
            </button>
          );
        })}
      </div>
      {checked && (
        <div role="status" className={`rounded-2xl px-4 py-3.5 text-[14.5px] leading-relaxed motion-safe:animate-rise ${right ? 'bg-aqua/45' : 'bg-peach/55'}`}>
          <b>{right ? 'Correct.' : 'Not quite. Try another answer.'}</b> {right && q.why}
          {!right && tries >= 2 && <span className="mt-1 block text-fg/70">Hint: {q.why}</span>}
        </div>
      )}
      {right && <button type="button" className="btn-primary h-12 w-full sm:w-auto sm:px-8" onClick={next}>{i + 1 < questions.length ? 'Next question' : 'See my result'}</button>}
    </div>
  );
}
