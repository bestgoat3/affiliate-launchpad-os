'use client';
import Link from '@/components/AppLink';
import { useEffect, useRef, useState } from 'react';
import { useLive } from './useLive';
import { SourceIcon, sourceLabel } from '@/components/SourceIcon';
import { IconBell } from './Icons';

/** Today's clicks, ticking up live with a soft pulse when new clicks arrive. */
export function LiveClickCounter({ initial }: { initial: number }) {
  const d = useLive();
  const v = d?.today.clicks ?? initial;
  const prev = useRef(v);
  const [bump, setBump] = useState(false);
  useEffect(() => {
    if (v > prev.current) { setBump(true); const t = setTimeout(() => setBump(false), 900); prev.current = v; return () => clearTimeout(t); }
    prev.current = v;
  }, [v]);
  return (
    <span className={`num inline-block transition-transform duration-300 ${bump ? 'scale-110 text-uv' : ''}`} aria-live="polite" aria-atomic="true">
      {v.toLocaleString('en-US')}
    </span>
  );
}

/** Most recent clicks, newest first, with platform icons. */
export function LiveFeed({ initial }: { initial: { id: string; ts: string; source: string; device: string | null; country: string | null; offer: string | null; link: string }[] }) {
  const d = useLive();
  const rows = d?.recent ?? initial;
  const seen = useRef(new Set(initial.map((r) => r.id)));
  const fresh = new Set(rows.filter((r) => !seen.current.has(r.id)).map((r) => r.id));
  useEffect(() => { rows.forEach((r) => seen.current.add(r.id)); }, [rows]);
  if (!rows.length) return <p className="py-8 text-center text-sm text-muted">Clicks appear here the second someone taps your link.</p>;
  return (
    <ul className="divide-y divide-line/[.06]" aria-live="polite">
      {rows.map((r) => (
        <li key={r.id} className={`flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 ${fresh.has(r.id) ? 'motion-safe:animate-rise' : ''}`}>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-ink text-pearl [--icon-cut:#0E0B1A]"><SourceIcon source={r.source} size={15} /></span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{r.offer ? <>{r.offer} <span className="font-normal text-muted">· {r.link}</span></> : r.link}</div>
            <div className="text-[11px] text-muted">{sourceLabel(r.source)}{r.device ? ` · ${r.device}` : ''}{r.country ? ` · ${r.country}` : ''}</div>
          </div>
          <time className="num shrink-0 text-[11px] text-muted" dateTime={r.ts}><Ago ts={r.ts} /></time>
        </li>
      ))}
    </ul>
  );
}

function Ago({ ts }: { ts: string }) {
  // null until mounted: the server render and hydration show the same absolute time, so they never mismatch.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  if (now == null) return <>{new Date(ts).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' })}</>;
  const s = Math.max(0, (now - new Date(ts).getTime()) / 1000);
  return <>{s < 45 ? 'just now' : s < 3600 ? `${Math.round(s / 60)}m` : s < 86400 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`}</>;
}

/** Floating notification bell with live unread count. */
export function NotificationBell({ initial }: { initial: number }) {
  const d = useLive();
  const n = d?.unread ?? initial;
  return (
    <Link href="/app#notifications" aria-label={n ? `${n} unread notifications` : 'Notifications'}
      className="fixed bottom-5 right-5 z-40 grid h-12 w-12 place-items-center rounded-full border border-white/60 bg-card/80 text-fg shadow-[0_18px_40px_-16px_rgba(14,11,26,.45)] backdrop-blur-xl transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-uv [[data-theme=dark]_&]:border-white/10">
      <IconBell size={20} />
      {n > 0 && <span className="num absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-uv px-1 text-[10px] font-semibold text-white ring-2 ring-bg">{n > 9 ? '9+' : n}</span>}
    </Link>
  );
}
