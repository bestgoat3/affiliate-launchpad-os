'use client';
import { useEffect, useMemo, useState } from 'react';
import { IconCalendar, IconClock, IconVideo, IconCheck } from './Icons';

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
const hourIn = (iso: string, tz: string) => Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(new Date(iso)));

/** Day grid → grouped times → confirm. Times render in the visitor's own zone after mount (no SSR mismatch). */
export default function SlotPicker({ slots, minutes, token, name, email, phone, current, action }: Props) {
  const [tz, setTz] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'); }, []);

  const days = useMemo(() => {
    if (!tz) return [] as [string, string[]][];
    const m = new Map<string, string[]>();
    for (const s of slots) { const k = dayKey(new Date(s), tz); m.set(k, [...(m.get(k) ?? []), s]); }
    return [...m.entries()];
  }, [slots, tz]);
  useEffect(() => { if (days.length && !day) setDay(days[0][0]); }, [days, day]);

  if (!tz) return <div className="h-72 animate-pulse rounded-2xl bg-line/[0.05] motion-reduce:animate-none" aria-busy="true" aria-label="Loading available times" />;
  if (!days.length) return (
    <div className="py-12 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-ink text-pearl"><IconCalendar /></span>
      <p className="mt-4 font-semibold">No open times in the next two weeks.</p>
      <p className="mt-1 text-sm text-muted">We&apos;ll email you as soon as new times open up.</p>
    </div>
  );

  const tzName = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'long' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? tz;
  const fmtDay = (k: string) => { const [y, mo, d] = k.split('-').map(Number); const dt = new Date(Date.UTC(y, mo - 1, d, 12)); return { wd: dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }), d: dt.getUTCDate(), mo: dt.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), long: dt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }) }; };
  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz });
  const fmtFull = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: tz });
  const times = days.find(([k]) => k === day)?.[1] ?? [];
  const groups = [
    { label: 'Morning', list: times.filter((t) => hourIn(t, tz) < 12) },
    { label: 'Afternoon', list: times.filter((t) => hourIn(t, tz) >= 12 && hourIn(t, tz) < 17) },
    { label: 'Evening', list: times.filter((t) => hourIn(t, tz) >= 17) },
  ].filter((g) => g.list.length);

  return (
    <div>
      {current && <div className="mb-6 flex items-start gap-3 rounded-2xl border border-iris/60 bg-iris/20 px-4 py-3 text-[14.5px]"><IconCalendar size={18} className="mt-0.5 shrink-0 text-uv" /><span>Your call is booked for <b>{fmtFull(current)}</b>. Pick a new time below to move it.</span></div>}

      <div className="flex items-center justify-between gap-3"><div className="label">1 · Pick a day</div><span className="text-[12px] text-muted">Next 2 weeks</span></div>
      <div className="-mx-1 mt-3 flex snap-x gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:none]" role="listbox" aria-label="Days with open times">
        {days.map(([k, list]) => {
          const f = fmtDay(k); const on = k === day;
          return (
            <button key={k} type="button" role="option" aria-selected={on} aria-label={`${f.long}, ${list.length} times open`} onClick={() => { setDay(k); setPick(null); }}
              className={`flex w-[68px] shrink-0 snap-start flex-col items-center rounded-2xl border py-3 transition duration-200 motion-reduce:transition-none ${on ? 'border-ink bg-ink text-pearl shadow-[0_14px_30px_-14px_rgb(14_11_26/.55)]' : 'border-line/12 bg-card/80 hover:-translate-y-0.5 hover:border-uv/40'}`}>
              <span className="text-[10.5px] font-semibold uppercase tracking-label opacity-70">{f.wd}</span>
              <span className="num mt-1 text-[22px] font-semibold leading-none">{f.d}</span>
              <span className="mt-1 text-[11px] opacity-60">{f.mo}</span>
              <span className={`mt-2 h-1 w-6 rounded-full ${on ? 'bg-iris' : 'bg-uv/30'}`} aria-hidden />
            </button>
          );
        })}
      </div>

      <div className="mt-7 flex flex-wrap items-baseline justify-between gap-2"><div className="label">2 · Pick a time</div><span className="text-[12px] text-muted">Shown in {tzName}</span></div>
      <div className="mt-3 space-y-4">
        {groups.map((g) => (
          <div key={g.label}>
            <div className="mb-2 text-[12px] font-medium text-muted">{g.label}</div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="listbox" aria-label={`${g.label} times`}>
              {g.list.map((iso) => {
                const on = iso === pick;
                return (
                  <button key={iso} type="button" role="option" aria-selected={on} data-slot={iso} onClick={() => setPick(iso)}
                    className={`num rounded-xl border px-2 py-3 text-[14px] font-medium transition duration-150 motion-reduce:transition-none ${on ? 'border-uv bg-uv text-white shadow-lift' : 'border-line/12 bg-card/80 hover:border-uv/50 hover:bg-card'}`}>
                    {fmtTime(iso)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {pick && (
        <form action={action} onSubmit={() => setBusy(true)} className="flow-rise mt-8 overflow-hidden rounded-[22px] border border-line/10 bg-card/80">
          <div className="flex items-start gap-4 bg-ink px-5 py-5 text-pearl sm:px-6">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/10"><IconCheck /></span>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-label text-pearl/60">3 · Confirm your call</div>
              <p className="mt-1 text-[18px] font-semibold leading-snug">{fmtFull(pick)}</p>
              <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-pearl/70"><span className="inline-flex items-center gap-1.5"><IconClock size={14} />{minutes} minutes</span><span className="inline-flex items-center gap-1.5"><IconVideo size={14} />Video call</span></p>
            </div>
          </div>
          <div className="space-y-4 p-5 sm:p-6">
            <input type="hidden" name="t" value={token} /><input type="hidden" name="start" value={pick} /><input type="hidden" name="tz" value={tz} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm"><span className="label">Name</span><input className="input mt-1.5 bg-line/[0.03]" value={name} readOnly /></label>
              <label className="text-sm"><span className="label">Email</span><input className="input mt-1.5 bg-line/[0.03]" value={email} readOnly /></label>
              <label className="text-sm"><span className="label">Phone (optional)</span><input className="input mt-1.5" name="phone" defaultValue={phone} inputMode="tel" autoComplete="tel" /></label>
              <label className="text-sm"><span className="label">Anything we should know? (optional)</span><input className="input mt-1.5" name="note" maxLength={500} placeholder="e.g. I mostly post on TikTok" /></label>
            </div>
            <button className="btn-primary h-12 w-full text-[15.5px] sm:w-auto sm:px-8" disabled={busy} aria-busy={busy}>
              {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden />}
              {busy ? 'Booking…' : current ? 'Move my call' : 'Book my call'}
            </button>
            <p className="text-[12.5px] text-muted">A calendar invite lands in your inbox right away and adds itself to your calendar.</p>
          </div>
        </form>
      )}
    </div>
  );
}
