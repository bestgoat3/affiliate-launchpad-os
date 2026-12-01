import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { after } from 'next/server';
import type { Metadata } from 'next';
import { Aurora, Logo } from '@/components/ui';
import { SourceIcon, sourceLabel } from '@/components/SourceIcon';
import CreatorAvatar from '@/components/CreatorAvatar';
import { brand } from '@/lib/settings';
import { loadCreatorPage, recordPageEvent } from '@/lib/creator-page';
import { classifySource } from '@/lib/sources';
import { ownHosts } from '@/lib/tracking';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await loadCreatorPage(slug.toLowerCase());
  if (!d) return { title: 'Not found', robots: { index: false } };
  return { title: `${d.partner.display_name}'s picks`, description: `Money tools ${d.partner.display_name} recommends.`, robots: { index: false } };
}

// Each creator's own landing page. Every button is the creator's tracked link (sub-link "profile").
export default async function CreatorProfile({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string>> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const d = await loadCreatorPage(slug.toLowerCase());
  if (!d) notFound();
  const h = await headers();
  const source = classifySource({ utmSource: sp.utm_source, src: sp.src, ua: h.get('user-agent'), referrer: h.get('referer'), ownHosts: ownHosts() });
  after(() => recordPageEvent(d.partner.id, null, 'view', source).catch(() => undefined));
  const b = await brand();
  const { partner, offers } = d;
  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
        <Logo name={b.name} />
        <span className="label">Creator picks</span>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16">
        <p className="mb-6 rounded-2xl border border-line/10 bg-card/70 px-4 py-3 text-xs leading-relaxed text-muted backdrop-blur">
          <b className="text-fg">Advertiser disclosure:</b> {partner.display_name} earns a commission when you sign up through the links on this page, at no extra cost to you. Offers, terms, and eligibility are set by each provider. This is not financial advice.
        </p>
        <section className="glass flex flex-col items-center px-6 py-9 text-center">
          <CreatorAvatar name={partner.display_name} sources={partner.avatars} size={104} />
          <h1 className="mt-5 text-[30px] font-semibold leading-tight tracking-tight sm:text-[38px]">{partner.display_name}&apos;s <span className="pop">picks.</span></h1>
          <p className="mt-2 max-w-md text-muted">The money tools I actually recommend. Tap one to see if it fits you.</p>
          {partner.socials.length > 0 && (
            <ul className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Social profiles">
              {partner.socials.map((s) => (
                <li key={s.platform + s.handle}>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer me" className="inline-flex items-center gap-2 rounded-full border border-line/15 bg-card/80 px-3.5 py-2 text-sm font-medium transition hover:border-uv/40">
                      <SourceIcon source={s.platform} size={15} /><span>{s.handle ? '@' + s.handle : sourceLabel(s.platform)}</span><span className="sr-only"> on {sourceLabel(s.platform)}</span>
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-2 rounded-full border border-line/15 bg-card/80 px-3.5 py-2 text-sm font-medium">
                      <SourceIcon source={s.platform} size={15} /><span>@{s.handle}</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-8 grid gap-4 sm:grid-cols-2" aria-label="Recommended offers">
          {offers.map((o) => (
            <article key={o.id} className="card flex flex-col">
              <div className="flex items-center justify-between gap-3">
                <span className="label">{o.vertical}</span>
                {o.featured && <span className="rounded-full bg-iris/50 px-2.5 py-0.5 text-[11px] font-semibold text-ink">Top pick</span>}
              </div>
              <h2 className="mt-2 text-lg font-semibold leading-snug">{o.name}</h2>
              <ul className="mt-3 flex-1 space-y-2 text-sm text-muted">
                {o.key_points.map((k) => <li key={k} className="flex gap-2.5"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-uv" />{k}</li>)}
              </ul>
              <a href={`/c/${partner.slug}/go/${o.slug}?src=${source}`} rel="nofollow sponsored" className="btn-primary mt-5 w-full" data-offer={o.slug}>
                Check it out
              </a>
            </article>
          ))}
        </section>
        {offers.length === 0 && <p className="mt-8 text-center text-muted">New picks are coming soon.</p>}

        <footer className="mt-12 space-y-2 text-center text-xs leading-relaxed text-muted">
          <p>{partner.display_name} is an independent creator partner of {b.name}. Rates, approval, and rewards are decided by each provider and are never guaranteed.</p>
          <p><a href="/legal/disclosures" className="underline">Disclosures</a> · <a href="/legal/privacy" className="underline">Privacy</a> · <a href="/legal/terms" className="underline">Terms</a></p>
        </footer>
      </main>
    </div>
  );
}
