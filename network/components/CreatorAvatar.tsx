'use client';
import { useEffect, useRef, useState } from 'react';

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'N';

/** Round creator photo with a soft iris ring. Tries each source in order, then falls back to a monogram. */
export default function CreatorAvatar({ name, sources, size = 96 }: { name: string; sources: string[]; size?: number }) {
  const [i, setI] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const src = sources[i];

  // An image can fail before React hydrates (so onError never fires): check once mounted.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete) {
      if (el.naturalWidth === 0) setI((x) => x + 1); else setLoaded(true);
    }
  }, [src]);

  const ring = 'relative rounded-full p-1 bg-gradient-to-br from-iris via-iris/60 to-peach/70 shadow-lift';
  const mono = (
    <div aria-hidden className="grid h-full w-full place-items-center rounded-full bg-ink font-semibold text-pearl" style={{ fontSize: size * 0.32 }}>{initials(name)}</div>
  );
  return (
    <div className={ring} style={{ width: size + 8, height: size + 8 }}>
      {!loaded && mono}
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} ref={img} src={src} alt={`${name}'s profile photo`} width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer"
          className={`absolute inset-1 h-[calc(100%-0.5rem)] w-[calc(100%-0.5rem)] rounded-full border-2 border-pearl bg-pearl object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setLoaded(true)} onError={() => { setLoaded(false); setI((x) => x + 1); }} />
      )}
    </div>
  );
}
