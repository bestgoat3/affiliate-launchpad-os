'use client';
import { useEffect, useState } from 'react';

const isCalendly = (src: string) => /^https:\/\/([a-z0-9-]+\.)?calendly\.com\//.test(src);

// Booking embed for Calendly or Google Calendar appointment schedules.
// Calendly: the inline embed posts "calendly.event_scheduled" to the parent window; we forward it (no paid webhook needed).
// Google Calendar: no booking event is exposed, so the applicant confirms with the time they picked.
export default function CalendlyEmbed({ src, appId, token }: { src: string; appId: string; token: string }) {
  const [booked, setBooked] = useState(false);
  const [when, setWhen] = useState('');
  const [busy, setBusy] = useState(false);
  const calendly = isCalendly(src);

  const confirm = async (payload: Record<string, string>) => {
    setBusy(true);
    await fetch(`/api/applications/${appId}/booked`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, ...payload }),
    }).catch(() => undefined);
    setBusy(false);
    setBooked(true);
  };

  useEffect(() => {
    if (!calendly) return;
    const onMsg = (e: MessageEvent) => {
      if (!/^https:\/\/([a-z0-9-]+\.)?calendly\.com$/.test(e.origin)) return;
      if (e.data?.event !== 'calendly.event_scheduled') return;
      void confirm({ event_uri: e.data?.payload?.event?.uri ?? '', invitee_uri: e.data?.payload?.invitee?.uri ?? '' });
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId, token, calendly]);

  return (
    <>
      {booked && <div role="status" className="border-b border-line/10 bg-aqua/50 px-5 py-3 text-sm font-medium">Booked. Check your email for the calendar invite. We&apos;ll send reminders before the call.</div>}
      <iframe title="Book a call" src={src} className="h-[760px] w-full bg-white" loading="lazy" />
      <p className="px-5 pt-3 text-sm text-muted">Calendar not loading? <a href={src} target="_blank" rel="noopener noreferrer" className="text-uv underline">Open the booking page</a>, then come back here.</p>
      {!calendly && !booked && (
        <form
          className="flex flex-col gap-3 border-t border-line/10 p-5 sm:flex-row sm:items-end"
          onSubmit={(e) => { e.preventDefault(); if (when) void confirm({ start_time: new Date(when).toISOString() }); }}
        >
          <label className="flex-1 text-sm">
            <span className="label">After you book, enter the time you picked</span>
            <input type="datetime-local" required value={when} onChange={(e) => setWhen(e.target.value)}
              className="mt-2 w-full rounded-xl border border-line/15 bg-white/80 px-4 py-3" />
          </label>
          <button disabled={busy} className="rounded-full bg-uv px-6 py-3 font-semibold text-white disabled:opacity-60">I booked my call</button>
        </form>
      )}
    </>
  );
}
