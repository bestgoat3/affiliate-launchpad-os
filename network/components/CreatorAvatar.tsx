'use client';
import { useState } from 'react';

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'N';

/** Round creator photo with a soft iris ring. Tries each source in order, then falls back to a monogram. */
export default function CreatorAvatar({ name, sources, size = 96 }: { name: string; sources: string[]; size?: number }) {
  const [i, setI] = useState(0);
  const src = sources[i];
  const ring = 'rounded-full p-1 bg-gradient-to-br from-iris via-iris/60 to-peach/70 shadow-lift';
  if (!src) {
    return (
      <div className={ring} style={{ width: size + 8, height: size + 8 }}>
        <div aria-hidden className="grid h-full w-full place-items-center rounded-full bg-ink font-semibold text-pearl" style={{ fontSize: size * 0.32 }}>{initials(name)}</div>
      </div>
    );
  }
  return (
    <div className={ring} style={{ width: size + 8, height: size + 8 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`${name}'s profile photo`} width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer"
        className="h-full w-full rounded-full border-2 border-pearl bg-pearl object-cover" onError={() => setI((x) => x + 1)} />
    </div>
  );
}
