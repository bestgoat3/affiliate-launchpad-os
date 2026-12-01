'use client';
import { useEffect, useState } from 'react';

// Works without Calendly webhooks (which need a paid plan): the inline embed posts
// "calendly.event_scheduled" to the parent window; we forward it to our API.
export default function CalendlyEmbed({ src, appId, token }: { src: string; appId: string; token: string }) {
  const [booked, setBooked] = useState(false);
  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      if (!/^https:\/\/([a-z0-9-]+\.)?calendly\.com$/.test(e.origin)) return;
      if (e.data?.event !== 'calendly.event_scheduled') return;
      setBooked(true);
      await fetch(`/api/applications/${appId}/booked`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, event_uri: e.data?.payload?.event?.uri ?? '', invitee_uri: e.data?.payload?.invitee?.uri ?? '' }),
      }).catch(() => undefined);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [appId, token]);
  return (
    <>
      {booked && <div role="status" className="border-b border-line/10 bg-aqua/50 px-5 py-3 text-sm font-medium">Booked. Check your email for the confirmation. We&apos;ll send reminders before the call.</div>}
      <iframe title="Book a call" src={src} className="h-[760px] w-full bg-white" loading="lazy" />
    </>
  );
}
