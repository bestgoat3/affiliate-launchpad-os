'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** When the provider list wasn't ready on first render, re-render the page a few times until it is. */
export default function ComparisonRefresh({ delayMs = 2500, max = 3 }: { delayMs?: number; max?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => { n += 1; router.refresh(); if (n >= max) clearInterval(id); }, delayMs);
    return () => clearInterval(id);
  }, [router, delayMs, max]);
  return null;
}
