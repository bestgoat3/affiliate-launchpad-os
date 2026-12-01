'use client';
import { useEffect, useRef, useState } from 'react';

type Item = { kind: string; at: string; partner: string; offer: string | null; detail: string | null; amount: number | null };
const money = (c: number) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
// Before mount (server render + hydration) the time is an absolute Pacific time, identical on server and browser,
// so hydration never mismatches. Relative "12s ago" starts after mount.
const TZ = 'America/Los_Angeles';
const stamp = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const ago = (iso: string, now: number | null) => {
  if (now == null) return stamp(iso);
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
};

/** Live clicks + conversions. Polls /admin/feed every 10s with a since-cursor; pauses while the tab is hidden. */
export default function LiveFeed({ initial, demo }: { initial: Item[]; demo: boolean }) {
  const [items, setItems] = useState<Item[]>(initial);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<'live' | 'paused' | 'offline'>('live');
  const [now, setNow] = useState<number | null>(null);
  const cursor = useRef<string>(initial[0]?.at ?? new Date(0).toISOString());

  useEffect(() => { setNow(Date.now()); }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const poll = async () => {
      if (document.hidden) { setStatus('paused'); timer = setTimeout(poll, 10_000); return; }
      try {
        const r = await fetch(`/admin/feed?demo=${demo ? 1 : 0}&since=${encodeURIComponent(cursor.current)}`, { cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        const incoming: Item[] = j.items ?? [];
        if (incoming.length) {
          cursor.current = incoming[0].at;
          setItems((prev) => [...incoming, ...prev].slice(0, 30));
          setFresh(new Set(incoming.map((i) => i.at + i.partner)));
        }
        setStatus('live');
      } catch { setStatus('offline'); }
      setNow(Date.now());
      if (!stopped) timer = setTimeout(poll, 10_000);
    };
    timer = setTimeout(poll, 10_000);
    const vis = () => { if (!document.hidden) { clearTimeout(timer); poll(); } };
    document.addEventListener('visibilitychange', vis);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', vis); };
  }, [demo]);

  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-[12px] text-muted" aria-live="polite">
        <span className={`relative inline-flex h-2 w-2 rounded-full ${status === 'live' ? 'bg-good' : status === 'paused' ? 'bg-[#d97706]' : 'bg-bad'}`}>
          {status === 'live' && <span className="absolute inset-0 animate-ping rounded-full bg-good/60 motion-reduce:hidden" />}
        </span>
        {status === 'live' ? 'Live · updates every 10s' : status === 'paused' ? 'Paused while tab is hidden' : 'Reconnecting…'}
      </div>
      {items.length ? (
        <ol className="max-h-[440px] space-y-1 overflow-y-auto pr-1">
          {items.map((f, i) => {
            const conv = f.kind === 'conversion';
            const isNew = fresh.has(f.at + f.partner);
            return (
              <li key={f.at + f.partner + i} className={`flex items-start gap-3 rounded-xl px-2.5 py-2 transition-colors duration-1000 ${isNew ? 'bg-iris/35' : 'hover:bg-card/80'}`}>
                <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${conv ? 'bg-aqua/70 text-[#06463a]' : 'bg-line/5 text-muted'}`} aria-hidden>
                  {conv
                    ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 3v18M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.3-4.5 3 1.6 2.7 4.5 3.2 4.5 1.5 4.5 3.3-2 3-4.5 3-4.5-1.3-4.5-3" /></svg>
                    : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3.5v6M5 7.5l3 2M4.5 13H9l3 8 2-5.5 5.5-2z" /></svg>}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px]"><span className="font-semibold">{f.partner}</span> <span className="text-muted">{conv ? 'converted on' : 'click on'}</span> {f.offer ?? '—'}</div>
                  <div className="truncate text-[12px] text-muted">{f.detail}</div>
                </div>
                <div className="shrink-0 text-right">
                  {f.amount != null && <div className="num text-[13px] font-semibold text-good">+{money(f.amount)}</div>}
                  <div className="num text-[11px] text-muted"><time dateTime={f.at} title={stamp(f.at) + ' PT'}>{ago(f.at, now)}</time></div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : <p className="py-8 text-center text-[13.5px] text-muted">Clicks and conversions appear here the moment they happen.</p>}
    </div>
  );
}
