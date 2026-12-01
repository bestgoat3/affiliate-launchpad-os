'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Safety net for a Next.js 15.5 client-router bug. With route-level loading.tsx (server-rendered Suspense
 * boundaries), the router sometimes received a Server Action's answer (a redirect, or a refreshed page after
 * revalidation) but never showed it: the button seemed to do nothing, the page went blank, or onboarding showed
 * the previous step, until the visitor refreshed by hand. The partner area no longer uses loading.tsx, which removes
 * the cause (0 failures in 50+ scripted tries, against roughly 1 in 5 before). This component stays as a backstop
 * and acts only when a page did not update:
 *  - redirect: if the address has not changed to the target within a few seconds, load the target page;
 *  - revalidated page: if nothing on the page changed, ask the router to refresh once.
 * Normal actions (the page updates right away) are never touched.
 */
const REDIRECT_GRACE_MS = 2500;
const REFRESH_GRACE_MS = 2500;

export default function ActionWatchdog() {
  const router = useRouter();
  useEffect(() => {
    const w = window as typeof window & { __nbActionWatchdog?: boolean };
    if (w.__nbActionWatchdog || typeof window.fetch !== 'function') return;
    w.__nbActionWatchdog = true;
    const orig = window.fetch.bind(window);
    let mutations = 0;
    const mo = new MutationObserver((list) => { mutations += list.length; });
    mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });

    const isAction = (init?: RequestInit) => {
      const h = init?.headers;
      if (!h) return false;
      if (h instanceof Headers) return h.has('next-action');
      if (Array.isArray(h)) return h.some(([k]) => k.toLowerCase() === 'next-action');
      return Object.keys(h).some((k) => k.toLowerCase() === 'next-action');
    };
    const here = () => location.pathname + location.search;

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await orig(input, init);
      try {
        if (!isAction(init)) return res;
        const redirect = res.headers.get('x-action-redirect');
        const revalidated = res.headers.get('x-action-revalidated');
        const startedAt = here();
        if (redirect) {
          const target = new URL(redirect.split(';')[0], location.href);
          if (target.origin !== location.origin) return res;
          const want = target.pathname + target.search;
          if (want === startedAt) return res;
          window.setTimeout(() => { if (here() === startedAt) window.location.assign(target.href); }, REDIRECT_GRACE_MS);
        } else if (revalidated && revalidated !== '[[],0,0]') {
          const before = mutations;
          window.setTimeout(() => { if (mutations === before && here() === startedAt) router.refresh(); }, REFRESH_GRACE_MS);
        }
      } catch { /* never break the request */ }
      return res;
    };
    return () => { mo.disconnect(); };
  }, [router]);
  return null;
}
