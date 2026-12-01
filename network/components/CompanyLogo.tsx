'use client';
import { useState } from 'react';
import { monogram } from '@/lib/logos';

/** Rounded glass tile with the company's logo; falls back to a monogram if the logo can't load. */
export default function CompanyLogo({ domain, name, size = 40, className = '' }: { domain?: string | null; name: string; size?: number; className?: string }) {
  const d = (domain ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
  const src = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) ? `/api/logo/${d}` : null;
  const [failed, setFailed] = useState(!src);
  return (
    <span
      className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-[28%] border border-white/70 bg-white/80 shadow-[0_1px_2px_rgba(14,11,26,0.06),0_8px_24px_-12px_rgba(91,46,255,0.25)] backdrop-blur ${className}`}
      style={{ width: size, height: size }}
      title={name}
    >
      {failed ? (
        <span className="font-semibold text-ink/70" style={{ fontSize: Math.round(size * 0.36) }} aria-hidden>{monogram(name)}</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src!} alt="" width={Math.round(size * 0.6)} height={Math.round(size * 0.6)} loading="lazy" decoding="async" referrerPolicy="no-referrer"
          onError={() => setFailed(true)} style={{ width: size * 0.6, height: size * 0.6 }} />
      )}
      <span className="sr-only">{name}</span>
    </span>
  );
}
