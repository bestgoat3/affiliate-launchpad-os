import Link from '@/components/AppLink';
import { Aurora, Logo } from '@/components/ui';
import { LegalFooter } from '@/components/LegalFooter';
import { brand } from '@/lib/settings';
import { LEGAL_PAGES, LAST_UPDATED } from '@/components/legal/content';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Legal', description: 'Terms, privacy, partner agreement and disclosures.' };

export default async function LegalIndex() {
  const b = await brand();
  return (
    <div>
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6"><Logo name={b.name} /></header>
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6">
        <div className="label">Last updated {LAST_UPDATED}</div>
        <h1 className="mt-3 text-[34px] font-semibold tracking-tight sm:text-[48px]">Legal &amp; <span className="pop">disclosures</span></h1>
        <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted">Plain-English policies for visitors, applicants and creator partners. Questions? Email <a className="text-uv underline" href={`mailto:${b.support_email}`}>{b.support_email}</a>.</p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LEGAL_PAGES.map((p) => (
            <li key={p.slug}>
              <Link href={`/legal/${p.slug}`} className="group block h-full rounded-[24px] border border-white/70 bg-white/70 p-6 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_18px_40px_-28px_rgba(14,11,26,.3)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-uv/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <div className="text-lg font-semibold tracking-tight">{p.title}</div>
                <p className="mt-2 text-sm text-muted">{p.description}</p>
                <span className="mt-4 inline-block text-sm font-medium text-uv">Read <span aria-hidden className="inline-block transition group-hover:translate-x-0.5">→</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <LegalFooter brandName={b.name} />
    </div>
  );
}
