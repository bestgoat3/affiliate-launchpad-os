import Link from '@/components/AppLink';
import { Aurora } from '@/components/ui';

export const metadata = { title: 'Page not found', robots: { index: false } };

/** Branded replacement for Next's bare "404 | This page could not be found." screen. */
export default function NotFound() {
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-4 py-16">
      <Aurora />
      <div className="relative w-full max-w-md rounded-[24px] border border-white/70 bg-card/70 p-8 text-center shadow-glass backdrop-blur-xl">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-iris/40 text-uv" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5M9 9l4 4M13 9l-4 4" /></svg>
        </div>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Error 404</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">We couldn&apos;t find that page</h1>
        <p className="mt-2 text-sm text-muted">The link may be old or mistyped. If someone sent it to you, ask them for a fresh one.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary">Go home</Link>
          <Link href="/login" className="btn-ghost">Log in</Link>
        </div>
      </div>
    </main>
  );
}
