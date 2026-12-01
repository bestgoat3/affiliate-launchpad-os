'use client';
import { useState } from 'react';
import Link from '@/components/AppLink';
import { BrandLogo } from './BrandLogo';

type Co = { name: string; domain: string; action: string; netCents: number | null; netPct: number | null };
type V = { key: string; name: string; upToNetCents: number; count: number; companies: Co[] };

const money = (c: number) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const SHOW = 4;

export default function CategoryExplorer({ verticals }: { verticals: V[] }) {
  const [k, setK] = useState(verticals[0]?.key);
  const v = verticals.find((x) => x.key === k) ?? verticals[0];
  if (!v) return null;
  const shown = v.companies.slice(0, SHOW);
  const hidden = v.companies.length - shown.length;
  return (
    <div className="lux overflow-hidden">
      <div role="tablist" aria-label="Offer categories" className="flex gap-1.5 overflow-x-auto border-b border-line/[.07] p-2.5 [scrollbar-width:none]">
        {verticals.map((x) => (
          <button
            key={x.key} role="tab" aria-selected={x.key === v.key} onClick={() => setK(x.key)}
            className={`shrink-0 rounded-full px-4 py-2 text-[14px] font-medium transition ${x.key === v.key ? 'bg-ink text-pearl shadow-[0_8px_20px_-10px_rgba(14,11,26,.7)]' : 'text-fg/65 hover:bg-white/70 hover:text-fg'}`}
          >
            {x.name}<span className={`ml-2 font-mono text-[12px] ${x.key === v.key ? 'text-pearl/60' : 'text-fg/40'}`}>{x.count}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-0 md:grid-cols-[280px_1fr]" role="tabpanel" aria-label={v.name}>
        <div className="border-b border-line/[.07] p-6 md:border-b-0 md:border-r md:p-8">
          <div className="label">{v.name}</div>
          <div className="mt-4 text-[13px] text-muted">You earn up to</div>
          <div className="fig text-[48px] font-semibold leading-none">{v.upToNetCents ? money(v.upToNetCents) : 'Rev share'}</div>
          <div className="mt-2 text-[13px] text-muted">per approved action</div>
          <div className="mt-6 text-sm"><span className="num font-semibold">{v.count}</span> <span className="text-muted">offers in this category</span></div>
        </div>
        <ul className="divide-y divide-line/[.06]">
          {shown.map((c, i) => (
            <li key={c.name + c.action + i} className="flex items-center gap-4 px-5 py-4 sm:px-7">
              <BrandLogo name={c.name} domain={c.domain} size={40} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{c.name}</div>
                <div className="truncate text-[13px] text-muted">{c.action}</div>
              </div>
              <div className="text-right">
                <div className="fig text-[19px] font-semibold">{c.netCents != null ? money(c.netCents) : `${c.netPct}%`}</div>
                <div className="text-[11px] text-muted">{c.netCents != null ? 'you earn' : 'revenue share'}</div>
              </div>
            </li>
          ))}
          {hidden > 0 && (
            <li className="relative flex items-center justify-between gap-4 px-5 py-4 sm:px-7">
              <div className="flex items-center gap-3 text-sm text-muted">
                <span className="flex -space-x-2 blur-[2px]" aria-hidden>
                  {v.companies.slice(SHOW, SHOW + 3).map((c, i) => <BrandLogo key={i} name={c.name} domain={c.domain} size={28} />)}
                </span>
                + {hidden} more {v.name.toLowerCase()} offer{hidden === 1 ? '' : 's'} inside
              </div>
              <Link href="/apply" className="text-sm font-semibold text-uv hover:underline">Unlock</Link>
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
