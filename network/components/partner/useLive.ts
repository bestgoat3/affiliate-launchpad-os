'use client';
import { useEffect, useRef, useState } from 'react';

export interface LiveClick { id: string; ts: string; source: string; device: string | null; country: string | null; offer: string | null; link: string }
export interface LiveData { today: { clicks: number; uniques: number }; month: { clicks: number }; recent: LiveClick[]; unread: number; at: string }

// One shared poller per page (several widgets subscribe to it).
type Sub = (d: LiveData) => void;
const subs = new Set<Sub>();
let last: LiveData | null = null;
let etag = '';
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

async function poll() {
  if (document.hidden) { schedule(); return; }
  try {
    const r = await fetch('/app/live', { headers: etag ? { 'If-None-Match': etag } : {}, cache: 'no-store', credentials: 'same-origin' });
    if (r.status === 200) {
      etag = r.headers.get('etag') ?? '';
      last = (await r.json()) as LiveData;
      subs.forEach((s) => s(last!));
    }
  } catch { /* offline: try again next tick */ }
  schedule();
}
function schedule() { if (timer) clearTimeout(timer); timer = subs.size ? setTimeout(poll, 10_000) : null; if (!timer) running = false; }
function onVisible() { if (!document.hidden && subs.size) { if (timer) clearTimeout(timer); void poll(); } }

/** Live partner data, refreshed every ~10s; pauses while the tab is hidden and refreshes on return. */
export function useLive(): LiveData | null {
  const [d, setD] = useState<LiveData | null>(last);
  const sub = useRef<Sub>((x) => setD(x));
  useEffect(() => {
    const s = sub.current;
    subs.add(s);
    if (!running) { running = true; document.addEventListener('visibilitychange', onVisible); void poll(); }
    else if (last) setD(last);
    return () => { subs.delete(s); if (!subs.size) { if (timer) clearTimeout(timer); timer = null; running = false; document.removeEventListener('visibilitychange', onVisible); } };
  }, []);
  return d;
}
