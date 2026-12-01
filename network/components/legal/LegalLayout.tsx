import Link from '@/components/AppLink';
import { Aurora, Logo } from '@/components/ui';
import { LegalFooter } from '@/components/LegalFooter';
import type { LegalDoc } from './content';
import { LEGAL_PAGES } from './content';

/** Text-first legal page: sticky table of contents on desktop, collapsible on mobile, clean print output. */
export function LegalLayout({ doc, page, brandName }: { doc: LegalDoc; page: string; brandName: string }) {
  return (
    <div className="legal-page">
      <div className="print:hidden"><Aurora dense /></div>
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 print:hidden">
        <Logo name={brandName} />
        <Link href="/legal" className="inline-flex min-h-[44px] items-center px-2 text-sm text-muted hover:text-fg">All policies</Link>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-4 sm:px-6 print:max-w-none print:p-0">
        <nav aria-label="Legal documents" className="-mx-4 mb-6 overflow-x-auto px-4 print:hidden">
          <ul className="flex min-w-max gap-2 text-sm">
            {LEGAL_PAGES.map((p) => (
              <li key={p.slug}>
                <Link
                  href={`/legal/${p.slug}`}
                  aria-current={p.slug === page ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center rounded-full border px-4 py-1.5 transition ${p.slug === page ? 'border-ink bg-ink text-pearl' : 'border-line/15 bg-white/60 text-muted hover:border-line/30 hover:text-fg'}`}
                >
                  {p.short}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="print:hidden">
            <div className="lg:sticky lg:top-6">
              <details className="group rounded-2xl border border-line/10 bg-white/60 p-4 backdrop-blur lg:open:bg-transparent lg:border-0 lg:bg-transparent lg:p-0" open>
                <summary className="label cursor-pointer list-none lg:pointer-events-none">On this page</summary>
                <ol className="mt-3 space-y-1.5 text-sm">
                  {doc.sections.map((s, i) => (
                    <li key={s.id}>
                      <a href={`#${s.id}`} className="flex gap-2 rounded-lg px-2 py-1 text-muted transition hover:bg-white/70 hover:text-fg">
                        <span className="num w-5 shrink-0 text-right text-xs leading-5 text-muted">{i + 1}</span>
                        <span>{s.title}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </details>
            </div>
          </aside>

          <article className="legal-article rounded-[28px] border border-white/70 bg-white/75 p-6 shadow-[0_1px_0_rgba(255,255,255,.8)_inset,0_24px_60px_-30px_rgba(14,11,26,.25)] backdrop-blur-xl sm:p-10 print:rounded-none print:border-0 print:bg-white print:p-0 print:shadow-none">
            <div className="label">Last updated {doc.updated}{doc.version ? ` · ${doc.version}` : ''}</div>
            <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-tight sm:text-[42px]">{doc.title}</h1>
            {doc.summary && <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted">{doc.summary}</p>}
            {doc.keyPoints && (
              <div className="mt-6 rounded-2xl border border-line/10 bg-pearl/70 p-5">
                <div className="label">The short version</div>
                <ul className="mt-3 space-y-2 text-[15px] leading-relaxed">
                  {doc.keyPoints.map((k, i) => <li key={i} className="flex gap-3"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-uv" />{k}</li>)}
                </ul>
              </div>
            )}
            <div className="legal-body mt-4 max-w-[68ch] text-[16px] leading-[1.75] text-fg/90 [&_a]:text-uv [&_a]:underline [&_a]:underline-offset-2 [&_b]:font-semibold [&_b]:text-fg [&_li]:mt-1.5 [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
              {doc.sections.map((s, i) => (
                <section key={s.id} id={s.id} className="scroll-mt-6 border-t border-line/10 pt-8 first:border-0 [&:not(:first-child)]:mt-10 print:break-inside-avoid-page">
                  <h2 className="text-[21px] font-semibold tracking-tight text-fg"><span className="num mr-2 text-sm text-muted">{String(i + 1).padStart(2, '0')}</span>{s.title}</h2>
                  {s.body}
                </section>
              ))}
            </div>
            <p className="mt-12 border-t border-line/10 pt-6 text-sm text-muted">Questions about this page? Email <a className="text-uv underline" href={`mailto:${doc.contactEmail}`}>{doc.contactEmail}</a>. <span className="print:hidden"><a href="#" className="ml-2 underline">Back to top</a></span></p>
          </article>
        </div>
      </main>
      <div className="print:hidden"><LegalFooter brandName={brandName} /></div>
    </div>
  );
}
