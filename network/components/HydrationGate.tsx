'use client';
import { use } from 'react';

/**
 * Holds the first hydration until the HTML document has finished parsing.
 *
 * Why: Next starts hydrating as soon as its async chunks run, which on a phone with the JS already cached can be
 * while the page's inline RSC payload (`self.__next_f.push(...)` scripts at the end of <body>) is still being parsed.
 * React Flight outlines parts of larger pages into separate rows ("$L14"), so hydration can reach a host element
 * (e.g. the admin shell <div>) whose children are still a pending lazy row. React then suspends inside that host
 * element and, when the row arrives, replays it with the hydration cursor already moved to its first child: it
 * compares the shell <div> with the Aurora <div> inside it and throws React #418, then re-renders the whole page
 * on the client (a visible flash). Reproduced on /admin/audit, /admin/emails, /admin?view=demo with a slow
 * connection and 6x CPU throttling (about 1 load in 4).
 *
 * Suspending here, in a function component above every host element of the page, is the path React supports
 * (`use` replays the function component, which touches no DOM). The server HTML stays on screen meanwhile, and by
 * DOMContentLoaded every payload row has been pushed, so hydration never meets a pending row. Pages in this app do
 * not stream Suspense boundaries, so this only waits for the last bytes of the document. Client-side navigations
 * (readyState is no longer "loading") are not affected.
 */
const parsed: Promise<void> | null =
  typeof document !== 'undefined' && document.readyState === 'loading'
    ? new Promise((resolve) => document.addEventListener('DOMContentLoaded', () => setTimeout(resolve, 0), { once: true }))
    : null;

export default function HydrationGate({ children }: { children: React.ReactNode }) {
  if (parsed && document.readyState === 'loading') use(parsed);
  return children;
}
