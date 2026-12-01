import Link from '@/components/AppLink';
import { Mark } from '@/components/ui';
import { LegalFooter } from '@/components/LegalFooter';
import { JsonLd } from '@/components/JsonLd';
import { GUIDES, breadcrumbLd, articleLd } from '@/lib/seo';

// Text-first, fast, crawlable layout for SEO guide pages. Same Aurora pearl system as the landing page.
export function GuideShell({
  brandName, path, eyebrow, title, pop, intro, updated, description, crumb, children,
}: {
  brandName: string; path: string; eyebrow: string; title: string; pop: string; intro: string; updated: string;
  description: string; crumb: string; children: React.ReactNode;
}) {
  const updatedLabel = new Date(updated + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(60%_60%_at_20%_10%,rgba(201,184,255,.45),transparent_70%),radial-gradient(50%_50%_at_85%_0%,rgba(255,210,176,.35),transparent_70%)]" />
      <JsonLd data={[breadcrumbLd([['Home', '/'], [crumb, path]]), articleLd({ title: `${title} ${pop}`, description, path, publisher: brandName, updated })]} />
      <header className="sticky top-0 z-50 px-3 pt-3 sm:px-6">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between rounded-full border border-white/80 bg-white/70 pl-4 pr-2 backdrop-blur-xl">
          <Link href="/" className="inline-flex min-h-[44px] items-center gap-2.5 font-semibold tracking-tight"><Mark name={brandName} size={28} /><span>{brandName}</span></Link>
          <Link href="/apply" className="btn-primary btn-sm !min-h-[44px] !px-4">Apply now</Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16">
        <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
          <ol className="flex flex-wrap gap-1.5"><li><Link href="/" className="hover:text-uv">Home</Link></li><li aria-hidden>/</li><li aria-current="page">{crumb}</li></ol>
        </nav>
        <p className="label mt-6">{eyebrow}</p>
        <h1 className="mt-3 text-[clamp(34px,6vw,56px)] font-semibold leading-[1.04] tracking-[-0.035em] text-ink">{title} <span className="pop">{pop}</span></h1>
        <p className="mt-5 text-[18px] leading-relaxed text-fg/75">{intro}</p>
        <p className="mt-4 text-[13px] text-muted">Updated {updatedLabel} · By the {brandName} partnerships team</p>

        <article className="guide-prose mt-10 space-y-6 text-[16px] leading-[1.75] text-fg/85 [&_h2]:mt-12 [&_h2]:text-[26px] [&_h2]:font-semibold [&_h2]:leading-tight [&_h2]:tracking-[-0.02em] [&_h2]:text-ink [&_h3]:mt-8 [&_h3]:text-[19px] [&_h3]:font-semibold [&_h3]:text-ink [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_a]:text-uv [&_a]:underline [&_a]:underline-offset-4">
          {children}
        </article>

        <aside className="mt-14 overflow-hidden rounded-[24px] bg-ink p-7 text-pearl sm:p-9">
          <p className="label !text-pearl/55">Invite-only network</p>
          <h2 className="mt-3 text-[28px] font-semibold leading-tight tracking-[-0.02em]">Promote these offers with <span className="font-serif font-normal italic text-iris">one application.</span></h2>
          <p className="mt-3 max-w-xl text-pearl/70">Tracked links for every offer, payouts shown before you post, and revenue matched to the advertiser network every morning. No fees.</p>
          <Link href="/apply" className="btn mt-6 !min-h-[48px] bg-pearl px-6 text-ink hover:bg-white">Apply in 3 minutes</Link>
        </aside>

        <nav aria-label="More guides" className="mt-12">
          <h2 className="label">More creator guides</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {GUIDES.filter((g) => g.path !== path).map((g) => (
              <li key={g.path}><Link href={g.path} className="flex min-h-[48px] items-center justify-between rounded-2xl border border-line/10 bg-white/60 px-4 text-[15px] font-medium hover:border-uv/40 hover:text-uv">{g.label}<span aria-hidden>→</span></Link></li>
            ))}
          </ul>
        </nav>
        <p className="mt-10 text-[12px] leading-relaxed text-muted">
          Payouts shown are what an approved creator earns per approved action and can change when advertisers update their terms. Earnings are not guaranteed and depend on your audience, content and the offers you choose. Always disclose affiliate links.
        </p>
      </main>
      <LegalFooter brandName={brandName} />
    </div>
  );
}

/** Category table for guide pages: vertical, example brands, up-to payout. */
export function CategoryTable({ rows }: { rows: { name: string; brands: string; upTo: string; count: number }[] }) {
  return (
    <div className="not-prose overflow-x-auto rounded-2xl border border-line/10 bg-white/70">
      <table className="w-full min-w-[520px] text-left text-[14px]">
        <thead className="bg-pearl/70 text-[12px] uppercase tracking-[0.08em] text-muted">
          <tr><th scope="col" className="px-4 py-3">Category</th><th scope="col" className="px-4 py-3">Example brands</th><th scope="col" className="px-4 py-3 text-right">Offers</th><th scope="col" className="px-4 py-3 text-right">Up to, per approval</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-t border-line/[.07]">
              <th scope="row" className="px-4 py-3 font-semibold text-ink">{r.name}</th>
              <td className="px-4 py-3 text-fg/75">{r.brands}</td>
              <td className="num px-4 py-3 text-right">{r.count}</td>
              <td className="num px-4 py-3 text-right font-semibold text-ink">{r.upTo}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
