'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Advertiser logo tile. Loads the cached logo from our own /api/logo/{domain} endpoint (same-origin, CSP-safe);
 * falls back to a clean monogram if there is no logo yet. Fixed size so the layout never shifts.
 */
export default function BrandLogo({ name, domain, size = 36, rounded = 10 }: { name: string; domain?: string | null; size?: number; rounded?: number }) {
  const [failed, setFailed] = useState(!domain);
  const [loaded, setLoaded] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    if (el && el.complete) { if (el.naturalWidth === 0) setFailed(true); else setLoaded(true); }
  }, []);
  const letters = name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '•';
  return (
    <span className="relative inline-grid shrink-0 place-items-center overflow-hidden border border-line/10 bg-white shadow-[0_1px_2px_rgb(14_11_26/.06)]"
      style={{ width: size, height: size, borderRadius: rounded }} title={name}>
      {(!loaded || failed) && <span aria-hidden className="font-semibold tracking-tight text-ink/70" style={{ fontSize: size * 0.34 }}>{letters}</span>}
      {!failed && domain && (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={img} src={`/api/logo/${encodeURIComponent(domain)}`} alt={`${name} logo`} width={size} height={size} loading="lazy" decoding="async"
          className={`absolute inset-0 h-full w-full object-contain p-[14%] transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
      )}
    </span>
  );
}
