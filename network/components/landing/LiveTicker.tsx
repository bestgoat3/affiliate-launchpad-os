'use client';
import { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';
import { SourceIcon } from '@/components/SourceIcon';

type Co = { name: string; domain: string; netCents: number };
type Ev = { id: number; kind: 'click' | 'conv'; co: Co; source: string; status?: 'Approved' | 'Pending' };

const SOURCES = ['tiktok', 'instagram', 'youtube', 'x', 'email', 'facebook'];
const money = (c: number) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });

// Deterministic sequence (same on server and client) so there is no hydration mismatch.
function eventAt(i: number, cos: Co[]): Ev {
  const co = cos[(i * 7 + 3) % cos.length];
  const kind = i % 3 === 2 ? 'conv' : 'click';
  return { id: i, kind, co, source: SOURCES[(i * 5 + 1) % SOURCES.length], status: i % 2 ? 'Approved' : 'Pending' };
}

/** Illustrative activity feed for the public hero. Labeled as such by the parent. */
export default function LiveTicker({ companies, rows = 4 }: { companies: Co[]; rows?: number }) {
  const [n, setN] = useState(rows);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setN((x) => x + 1), 2600);
    return () => clearInterval(t);
  }, []);
  if (!companies.length) return null;
  const events = Array.from({ length: rows }, (_, k) => eventAt(n - 1 - k, companies));
  return (
    <ul className="space-y-2" aria-label="Example activity">
      {/* Rows are keyed by slot, not by event: the <li> boxes never move or change their margins (a moving row
          used to animate its space-y margin with transition-all and nudge the whole page by a few pixels every
          2.6 s, i.e. layout shift). Only the content inside each row is replaced; the new top row rises in. */}
      {events.map((e, k) => (
        <li key={k} className="rounded-2xl border border-line/[.06] bg-white/80" style={{ opacity: 1 - k * 0.16 }}>
          <div key={e.id} className={`flex items-center gap-3 px-3 py-2.5 ${k === 0 ? 'animate-rise' : ''}`}>
            <BrandLogo name={e.co.name} domain={e.co.domain} size={34} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-medium">{e.co.name}</div>
              <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[12px] text-muted">
                <SourceIcon source={e.source} size={12} />
                <span className="truncate">{e.kind === 'click' ? 'New click · just now' : 'Conversion · today'}</span>
              </div>
            </div>
            {e.kind === 'conv' ? (
              <>
                <span className="fig text-[15px] font-semibold">+{money(e.co.netCents)}</span>
                <span className={`hidden rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline ${e.status === 'Approved' ? 'bg-aqua/60 text-[#06463a]' : 'bg-peach/70 text-[#5f3200]'}`}>{e.status}</span>
              </>
            ) : (
              <span className="rounded-full bg-iris/35 px-2 py-0.5 text-[11px] font-medium text-[#2c1385]">Click</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
