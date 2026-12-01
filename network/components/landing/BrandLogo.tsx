'use client';
import { useEffect, useRef, useState } from 'react';

/** Advertiser logo tile: the brand's own icon (by domain), falling back to a clean monogram. */
export function BrandLogo({ name, domain, size = 40, className = '' }: { name: string; domain: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement | null>(null);
  // An image can fail before hydration attaches onError; check its state once mounted.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth <= 16) setFailed(true);
  }, []);
  const initials = name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '·';
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-[30%] border border-line/10 bg-white shadow-[0_1px_0_rgba(255,255,255,.9)_inset,0_6px_16px_-8px_rgba(14,11,26,.25)] ${className}`}
      style={{ width: size, height: size }}
    >
      {failed ? (
        <span className="font-semibold tracking-tight text-fg/70" style={{ fontSize: size * 0.36 }}>{initials}</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={img}
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          onLoad={(e) => { if ((e.currentTarget as HTMLImageElement).naturalWidth <= 16) setFailed(true); }}
          style={{ width: size * 0.62, height: size * 0.62 }}
          className="object-contain"
        />
      )}
      <span className="sr-only">{name}</span>
    </span>
  );
}
