'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * <img> that never shows a broken-image icon: on error it renders `fallback` (a monogram, usually) or nothing.
 * Also catches an image that failed before hydration attached onError.
 */
export default function SafeImg({ fallback = null, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { fallback?: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img ref={ref} {...props} onError={(e) => { setFailed(true); props.onError?.(e); }} />;
}
