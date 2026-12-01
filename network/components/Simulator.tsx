'use client';
import { useMemo, useState } from 'react';

type O = { slug: string; name: string; netCents: number; cvr: number };
const money = (c: number) => '$' + Math.round(c / 100).toLocaleString('en-US');

export default function Simulator({ offers }: { offers: O[] }) {
  const [clicks, setClicks] = useState(1500);
  // Default 2%: a realistic creator-traffic conversion rate for finance offers (research/recruitment.md). Users can change it.
  const [cvr, setCvr] = useState(2);
  const [mix, setMix] = useState<Record<string, number>>(Object.fromEntries(offers.map((o) => [o.slug, Math.round(100 / Math.max(1, offers.length))])));
  const total = Object.values(mix).reduce((a, b) => a + b, 0) || 1;
  const monthly = useMemo(() => offers.reduce((s, o) => s + clicks * ((mix[o.slug] ?? 0) / total) * (cvr / 100) * o.netCents, 0), [offers, clicks, cvr, mix, total]);
  if (!offers.length) return <p className="text-muted">The simulator unlocks once confirmed payouts are published.</p>;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="card space-y-6">
        <Slider label="Link clicks per month" value={clicks} min={100} max={20000} step={100} onChange={setClicks} fmt={(v) => v.toLocaleString('en-US')} />
        <Slider label="Conversion rate" value={cvr} min={0.5} max={15} step={0.5} onChange={setCvr} fmt={(v) => `${v}%`} />
        {offers.length > 1 && (
          <div>
            <div className="label mb-3">Offer mix</div>
            {offers.map((o) => (
              <Slider key={o.slug} label={o.name} value={mix[o.slug] ?? 0} min={0} max={100} step={5} onChange={(v) => setMix({ ...mix, [o.slug]: v })} fmt={(v) => `${Math.round((v / total) * 100)}%`} small />
            ))}
          </div>
        )}
      </div>
      <div className="card flex flex-col justify-between bg-ink text-pearl [&_.label]:text-pearl/60">
        <div>
          <div className="label">Your estimated net earnings</div>
          <div className="num mt-4 text-[44px] font-semibold leading-none sm:text-[56px]" aria-live="polite">{money(monthly)}<span className="text-lg text-pearl/60">/mo</span></div>
          <div className="num mt-3 text-xl text-iris">{money(monthly * 12)} <span className="text-sm text-pearl/60">per year</span></div>
        </div>
        <p className="mt-6 text-xs leading-relaxed text-pearl/60">
          Estimate only, not a promise. It uses your share after our cut and the rates you set above. Real results depend on your audience,
          content, and advertiser approval. Most creators earn less than this, especially early on.
        </p>
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange, fmt, small }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string; small?: boolean }) {
  const id = label.replace(/\W+/g, '-').toLowerCase();
  return (
    <div className={small ? 'mb-3' : ''}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={small ? 'text-sm' : 'font-medium'}>{label}</label>
        <span className="num text-sm font-semibold">{fmt(value)}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full cursor-pointer accent-[#5B2EFF]" />
    </div>
  );
}
