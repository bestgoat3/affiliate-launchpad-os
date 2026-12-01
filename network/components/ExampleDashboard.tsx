'use client';
import { useState } from 'react';

// Illustrative only. Fixed sample numbers, not a real partner.
const DAYS = [3, 5, 4, 8, 6, 9, 12, 7, 10, 14, 11, 9, 13, 16, 12, 15, 18, 14, 17, 21, 16, 19, 22, 18, 24, 20, 23, 26, 22, 27, 25];
const VIEWS = { earnings: DAYS.map((d) => d * 3150), clicks: DAYS.map((d) => d * 41), conversions: DAYS.map((d) => Math.round(d * 0.9)) };
type K = keyof typeof VIEWS;

export default function ExampleDashboard() {
  const [k, setK] = useState<K>('earnings');
  const data = VIEWS[k];
  const max = Math.max(...data);
  const total = data.reduce((a, b) => a + b, 0);
  const show = (v: number) => (k === 'earnings' ? '$' + Math.round(v / 100).toLocaleString('en-US') : v.toLocaleString('en-US'));
  return (
    <div className="glass overflow-hidden p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="label">Example dashboard · Jordan R. · October</div>
          <div className="num mt-2 text-[34px] font-semibold">{show(total)}</div>
        </div>
        <div role="tablist" aria-label="Metric" className="flex gap-1 rounded-full border border-line/10 bg-card/70 p-1">
          {(['earnings', 'clicks', 'conversions'] as K[]).map((x) => (
            <button key={x} role="tab" aria-selected={k === x} onClick={() => setK(x)} className={`rounded-full px-3.5 py-1.5 text-sm capitalize transition ${k === x ? 'bg-ink text-pearl' : 'text-muted hover:text-fg'}`}>{x}</button>
          ))}
        </div>
      </div>
      <div className="mt-6 flex h-40 items-end gap-[3px]" aria-hidden>
        {data.map((v, i) => <div key={i} className="flex-1 rounded-t-[3px] bg-gradient-to-t from-uv to-iris" style={{ height: `${(v / max) * 100}%` }} />)}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Top offer', 'Business Registration'], ['Best link', 'IG story'], ['Conversion rate', '2.2%'], ['Tier', 'Senior Partner']].map(([a, b]) => (
          <div key={a} className="rounded-xl border border-line/10 bg-card/60 p-3"><div className="label">{a}</div><div className="mt-1 text-sm font-semibold">{b}</div></div>
        ))}
      </div>
      <p className="mt-5 text-xs text-muted">Example dashboard. Illustrative figures, not a real partner&apos;s results. Earnings are never guaranteed.</p>
    </div>
  );
}
