'use client';
import { createContext, useContext, useEffect, useOptimistic, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { Pill } from '@/components/ui';
import SubmitButton from '@/components/flows/SubmitButton';

type Step = { name: string; key: string; done: boolean };
const Ctx = createContext<{ advance: (key: string) => void; busy: boolean }>({ advance: () => undefined, busy: false });

/**
 * The onboarding checklist. A step's Server Action answers with the re-rendered page, but on a phone that answer can
 * arrive well after the tap; until then the finished step (and its enabled button) stayed on screen, so a second tap
 * re-submitted it or, once the next step rendered in the same spot, confirmed the next step (payout -> tax) unread.
 * Now a submitted step shows as done at once (optimistic), and every step button stays disabled until the server has
 * confirmed, so one tap is always one step. If the server rejects the step (?error=...), the optimistic state reverts.
 */
export function OnboardingSteps({ steps, bodies, intro }: { steps: Step[]; bodies: Record<string, React.ReactNode>; intro: React.ReactNode }) {
  const confirmed = steps.filter((s) => s.done).map((s) => s.key);
  const [doneKeys, markDone] = useOptimistic(confirmed, (cur: string[], key: string) => (cur.includes(key) ? cur : [...cur, key]));
  const busy = doneKeys.length > confirmed.length;
  const view = steps.map((s) => ({ ...s, done: doneKeys.includes(s.key) }));
  const doneCount = view.filter((s) => s.done).length;
  const current = view.findIndex((s) => !s.done);
  const pctDone = Math.round((doneCount / steps.length) * 100);

  // Bring the next step into view when it changes (on a phone the previous card collapses and the next one can sit
  // off screen). Only when it is actually out of view, so nothing moves under the finger otherwise.
  const currentRef = useRef<HTMLLIElement | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = currentRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.top > window.innerHeight * 0.75) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    }
  }, [current]);

  return (
    <Ctx.Provider value={{ advance: markDone, busy }}>
      <div className="label">Get set up · {doneCount} of {steps.length} done</div>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-line/10" role="progressbar" aria-valuenow={pctDone} aria-valuemin={0} aria-valuemax={100} aria-label="Setup progress">
        <div className="h-full rounded-full bg-uv transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${Math.max(4, pctDone)}%` }} />
      </div>
      {intro}
      <ol className="mt-8 space-y-4">
        {view.map(({ name, done, key }, i) => (
          <li key={key} ref={i === current ? currentRef : undefined} className={`card scroll-mt-4 ${i === current ? 'ring-2 ring-uv/30' : ''}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3"><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${done ? 'bg-aqua text-[#06463a]' : i === current ? 'bg-uv text-white' : 'bg-line/10 text-muted'}`}>{done ? '✓' : i + 1}</span><h2 className="font-semibold">{name}</h2></div>
              {done && <Pill tone="good">Done</Pill>}
            </div>
            {i === current && bodies[key] != null && <div className="mt-5">{bodies[key]}</div>}
          </li>
        ))}
      </ol>
    </Ctx.Provider>
  );
}

/** A step's form: marks the step done on screen as soon as it is submitted, then runs the Server Action. */
export function StepForm({ step, action, children, className = 'space-y-4', optimistic = true }: {
  step: string; action: (fd: FormData) => void | Promise<void>; children: React.ReactNode; className?: string; optimistic?: boolean;
}) {
  const { advance } = useContext(Ctx);
  return (
    <form className={className} action={async (fd) => { if (optimistic) advance(step); await action(fd); }}>
      {children}
    </form>
  );
}

/** Submit for a step: disabled (with a spinner) while this or any earlier step is still being saved. */
export function StepSubmit({ children }: { children: React.ReactNode }) {
  const { busy } = useContext(Ctx);
  const { pending } = useFormStatus();
  if (pending) return <SubmitButton pendingText="Saving…">{children}</SubmitButton>;
  return (
    <button type="submit" disabled={busy} aria-busy={busy} className="btn-primary">
      {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden />}
      <span>{children}</span>
    </button>
  );
}
