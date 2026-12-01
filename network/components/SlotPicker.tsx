'use client';
import { useEffect, useMemo, useState } from 'react';

interface Props {
  slots: string[];                 // ISO start times, already filtered for availability
  minutes: number;
  token: string;
  name: string;
  email: string;
  phone: string;
  current?: string | null;         // ISO start of the live booking (reschedule)
  action: (fd: FormData) => void | Promise<void>;
}

const dayKey = (d: Date, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export default function SlotPicker({ slots, minutes, token, name, email, phone, current, action }: Props) {
  // Times are shown in the visitor's own zone. Rendered after mount so server and browser never disagree.
  const [tz, setTz] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'); }, []);

  const days = useMemo(() => {
    if (!tz) return [];
    const m = new Map<string, string[]>();
    for (const s of slots) { const k = dayKey(new Date(s), tz); m.set(k, [...(m.get(k) ?? []), s]); }
    return [...m.entries()];
  }, [slots, tz]);
  useEffect(() => { if (days.length && !day) setDay(days[0][0]); }, [days, day]);

  if (!tz) return <div className="h-64 animate-pulse rounded-2xl bg-line/5" aria-busy="true" aria-label="Loading available times" />;
  if (!days.length) return <p className="py-10 text-center text-muted">No open times in the next two weeks. We&apos;ll email you as soon as new times open up.</p>;

  const tzName = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'long' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? tz;
  const fmtDay = (k: string) => { const [y, mo, d] = k.split('-').map(Number); const dt = new Date(Date.UTC(y, mo - 1, d, 12)); return { wd: dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }), md: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) }; };
  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz });
  const fmtFull = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: tz });
  const times = days.find(([k]) => k === day)?.[1] ?? [];

  return (
    <div>
      {current && <p className="mb-4 rounded-xl bg-iris/25 px-4 py-3 text-sm">Your call is booked for <b>{fmtFull(current)}</b>. Pick a new time below to move it.</p>}
      <div className="label">1 · Pick a day</div>
      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-2" role="listbox" aria-label="Days with open times">
        {days.map(([k, list]) => {
          const f = fmtDay(k); const on = k === day;
          return (
            <button key={k} type="button" role="option" aria-selected={on} onClick={() => { setDay(k); setPick(null); }}
              className={`flex min-w-[72px] shrink-0 flex-col items-center rounded-2xl border px-3 py-2.5 transition ${on ? 'border-ink bg-ink text-pearl' : 'border-line/15 bg-card/80 hover:border-uv/40'}`}>
              <span className="text-[11px] font-semibold uppercase tracking-label opacity-70">{f.wd}</span>
              <span className="mt-0.5 font-semibold">{f.md}</span>
              <span className="mt-0.5 text-[11px] opacity-60">{list.length} open</span>
            </button>
          );
        })}
      </div>
      <div className="mt-6 flex items-baseline justify-between gap-3"><div className="label">2 · Pick a time</div><span className="text-xs text-muted">Times in {tzName}</span></div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4" role="listbox" aria-label="Open times">
        {times.map((iso) => {
          const on = iso === pick;
          return (
            <button key={iso} type="button" role="option" aria-selected={on} data-slot={iso} onClick={() => setPick(iso)}
              className={`num rounded-xl border px-2 py-2.5 text-sm font-medium transition ${on ? 'border-uv bg-uv text-white shadow-lift' : 'border-line/15 bg-card/80 hover:border-uv/50'}`}>
              {fmtTime(iso)}
            </button>
          );
        })}
      </div>
      {pick && (
        <form action={action} onSubmit={() => setBusy(true)} className="mt-7 space-y-4 rounded-2xl border border-line/10 bg-card/70 p-5">
          <div className="label">3 · Confirm</div>
          <p className="text-lg font-semibold">{fmtFull(pick)} <span className="text-sm font-normal text-muted">· {minutes} min</span></p>
          <input type="hidden" name="t" value={token} /><input type="hidden" name="start" value={pick} /><input type="hidden" name="tz" value={tz} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm"><span className="label">Name</span><input className="input mt-1.5" value={name} readOnly /></label>
            <label className="text-sm"><span className="label">Email</span><input className="input mt-1.5" value={email} readOnly /></label>
            <label className="text-sm"><span className="label">Phone (optional)</span><input className="input mt-1.5" name="phone" defaultValue={phone} inputMode="tel" autoComplete="tel" /></label>
            <label className="text-sm"><span className="label">Anything we should know? (optional)</span><input className="input mt-1.5" name="note" maxLength={500} /></label>
          </div>
          <button className="btn-primary w-full sm:w-auto" disabled={busy}>{busy ? 'Booking…' : current ? 'Move my call' : 'Book my call'}</button>
          <p className="text-xs text-muted">You&apos;ll get a calendar invite by email right away. It adds itself to Google Calendar.</p>
        </form>
      )}
    </div>
  );
}
