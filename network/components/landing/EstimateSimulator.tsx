'use client';
import { useState } from 'react';

type Cat = { key: string; name: string; example: string; netEpc: [number, number] }; // net cents per click, low/high
const money = (c: number) => '$' + Math.round(c / 100).toLocaleString('en-US');
const PRESETS = [
  { label: 'Getting started', clicks: 300 },
  { label: 'Steady poster', clicks: 1000 },
  { label: 'Established', clicks: 4000 },
];

export default function EstimateSimulator({ categories }: { categories: Cat[] }) {
  const [clicks, setClicks] = useState(1000);
  const [key, setKey] = useState(categories.find((c) => c.key === 'business-registration')?.key ?? categories[0]?.key);
  const cat = categories.find((c) => c.key === key) ?? categories[0];
  if (!cat) return null;
  const lo = clicks * cat.netEpc[0];
  const hi = clicks * cat.netEpc[1];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_1fr]">
      <div className="lux p-6 sm:p-8">
        <div className="label">1 · What you'd promote</div>
        <div className="mt-4 flex flex-wrap gap-2">
          {categories.map((c) => (
            <button key={c.key} onClick={() => setKey(c.key)} aria-pressed={c.key === cat.key}
              className={`rounded-full border px-3.5 py-2 text-[14px] font-medium transition ${c.key === cat.key ? 'border-ink bg-ink text-pearl' : 'border-line/10 bg-white/70 text-fg/75 hover:border-line/25'}`}>
              {c.name}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[13px] text-muted">Brands like {cat.example}.</p>

        <div className="mt-8 flex items-baseline justify-between gap-3">
          <label htmlFor="sim-clicks" className="label">2 · Link clicks per month</label>
          <span className="num text-[22px] font-semibold">{clicks.toLocaleString('en-US')}</span>
        </div>
        <input id="sim-clicks" type="range" min={100} max={20000} step={100} value={clicks} onChange={(e) => setClicks(Number(e.target.value))} className="mt-3 w-full accent-[#5B2EFF]" />
        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.label} onClick={() => setClicks(p.clicks)} className={`rounded-full px-3 py-1.5 text-[13px] transition ${clicks === p.clicks ? 'bg-iris/50 text-ink' : 'bg-line/[.04] text-fg/65 hover:bg-line/[.08]'}`}>
              {p.label} · {p.clicks.toLocaleString('en-US')}
            </button>
          ))}
        </div>
      </div>

      <div className="lux-ink flex flex-col justify-between p-6 sm:p-8">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-label text-pearl/55">Estimated monthly earnings</div>
          <div className="fig mt-5 whitespace-nowrap text-[clamp(34px,4.6vw,52px)] font-semibold leading-none" aria-live="polite">
            {money(lo)}<span className="mx-1 text-pearl/35">–</span>{money(hi)}
          </div>
          <div className="mt-3 text-[15px] text-pearl/70">{money(lo * 12)} – {money(hi * 12)} a year</div>
          <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-white/10 pt-6 text-[13px]">
            <div><dt className="text-pearl/50">You earn per click</dt><dd className="num mt-1 text-[17px] font-semibold">${(cat.netEpc[0] / 100).toFixed(2)}–${(cat.netEpc[1] / 100).toFixed(2)}</dd></div>
            <div><dt className="text-pearl/50">Clicks</dt><dd className="num mt-1 text-[17px] font-semibold">{clicks.toLocaleString('en-US')}/mo</dd></div>
          </dl>
        </div>
        <p className="mt-8 text-[12px] leading-relaxed text-pearl/50">
          Based on the network&apos;s published average earnings per click for this category, shown as your take-home. An estimate, not a promise:
          results depend on your audience, content and advertiser approval, and new creators usually start lower.
        </p>
      </div>
    </div>
  );
}
