'use client';
import { useState, useTransition } from 'react';
import { requestAccess } from '@/app/app/actions';

/** Interactive "Request access" with an optimistic, calm state change. */
export default function RequestAccessButton({ offerId, company, initial = false, approval = '3–5 business days' }: { offerId: string; company?: string | null; initial?: boolean; approval?: string }) {
  const [requested, setRequested] = useState(initial);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  if (requested) {
    return (
      <div role="status" className="flex items-center gap-2 rounded-full border border-aqua/70 bg-aqua/40 px-4 py-2 text-sm font-medium text-ink transition-all">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        Requested · we&apos;ll email you when it&apos;s live
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => {
          setError('');
          const r = await requestAccess(offerId, company ?? null).catch(() => ({ ok: false, state: 'error' }));
          if (r.ok) setRequested(true); else setError(r.state === 'live' ? 'Already live. Refresh the page.' : 'Could not send the request. Try again.');
        })}
        className="btn-primary btn-sm disabled:opacity-60"
      >
        {pending ? 'Sending…' : 'Request access'}
      </button>
      <span className="text-xs text-muted">Typical approval: {approval}</span>
      {error && <span role="alert" className="w-full text-xs text-bad">{error}</span>}
    </div>
  );
}
