import { notFound, redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { after } from 'next/server';
import type { Metadata } from 'next';
import { Aurora, Logo } from '@/components/ui';
import { SourceIcon, sourceLabel } from '@/components/SourceIcon';
import CreatorAvatar from '@/components/CreatorAvatar';
import BrandLogo from '@/components/flows/BrandLogo';
import { IconArrow, IconShield } from '@/components/flows/Icons';
import '@/components/flows/flows.css';
import ComparisonRefresh from '@/components/ComparisonRefresh';
import { q, one } from '@/lib/db';
import { brand } from '@/lib/settings';
import { loadCreatorPage, recordPageEvent, partnerOfferAccess, retiredReplacement, comparisonClickTarget } from '@/lib/creator-page';
import { classifySource } from '@/lib/sources';
import { ownHosts } from '@/lib/tracking';
import { offerMode, companiesForPage, type PublicCompany } from '@/lib/comparison';

export const dynamic = 'force-dynamic';

async function load(slug: string, offerSlug: string) {
  const d = await loadCreatorPage(slug.toLowerCase());
  if (!d) return null;
  const access = await partnerOfferAccess(d.partner.id);
  // Retired offers (redirect_to_offer_id) land here too, even when the partner's access lists only the retired offer.
  const o = d.offers.find((x) => x.slug === offerSlug.toLowerCase()) ?? (await retiredReplacement(offerSlug.toLowerCase(), access));
  if (!o) return null;
  const row = await one<{ destination_url: string; destination_mode: string | null }>(`select destination_url, destination_mode from offers where id=$1`, [o.id]);
  return row ? { d, o, access, destination: row.destination_url, explicit: row.destination_mode } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string; offer: string }> }): Promise<Metadata> {
  const { slug, offer } = await params;
  const r = await load(slug, offer);
  if (!r) return { title: 'Not found', robots: { index: false } };
  const title = `${r.o.name} · recommended by ${r.d.partner.display_name}`;
  const description = `${r.d.partner.display_name}'s picks for ${r.o.name.toLowerCase()}. Compare options side by side.`;
  const path = `/c/${encodeURIComponent(r.d.partner.slug)}/${encodeURIComponent(r.o.slug)}`;
  const image = { url: `/og/l/${encodeURIComponent(r.d.partner.slug)}/${encodeURIComponent(r.o.slug)}`, width: 1200, height: 630, alt: title };
  return {
    title: `${r.o.name} · ${r.d.partner.display_name}'s picks`, description, robots: { index: false }, alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: 'Noblevant', type: 'website', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  };
}

/** Catalog companies for this offer (names + logo domains only), used to match logos and as a fallback list. */
async function catalog(offerId: string): Promise<{ company: string; domain: string | null }[]> {
  try {
    return await q(`select distinct on (company) company, domain from offer_companies where visible and offer_id=$1 order by company, featured desc, gross_payout_cents desc nulls last`, [offerId]);
  } catch { return []; }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function logoFor(c: PublicCompany, cat: { company: string; domain: string | null }[]): string | null {
  const n = norm(c.name);
  const hit = cat.find((x) => { const m = norm(x.company); return m && (m === n || n.startsWith(m) || m.startsWith(n)); });
  return hit?.domain ?? c.logoDomain;
}

// A creator's own comparison page for one offer. Each "Visit site" goes through the creator's tracked link
// (/go/...?co=company); the redirect sends the visitor straight to the provider with the network's tracking.
export default async function CreatorOfferPage({ params, searchParams }: { params: Promise<{ slug: string; offer: string }>; searchParams: Promise<Record<string, string>> }) {
  const { slug, offer } = await params;
  const sp = await searchParams;
  const r = await load(slug, offer);
  if (!r) notFound();
  const { d, o } = r;
  const mode = await offerMode(o.id, r.destination, r.explicit, { timeoutMs: 2500 });
  if (mode !== 'comparison') redirect(`/c/${d.partner.slug}/go/${o.slug}${sp.src ? `?src=${encodeURIComponent(sp.src)}` : ''}`);

  const h = await headers();
  const source = classifySource({ utmSource: sp.utm_source, src: sp.src, ua: h.get('user-agent'), referrer: h.get('referer'), ownHosts: ownHosts() });
  after(() => recordPageEvent(d.partner.id, o.id, 'view', source, 'offer').catch(() => undefined));

  // Sub-link the clicks are attributed to: the one the visitor arrived with (main=1 = the main link), else "profile";
  // it may live on a retired offer that redirects here, so retired links keep their own attribution.
  const target = await comparisonClickTarget(d.partner.id, o, r.access, { sub: sp.sub, main: sp.main === '1' });
  if (!target) notFound();
  const subPath = target.sub ? `/${target.sub}` : '';

  const [b, cat, companies] = await Promise.all([brand(), catalog(o.id), companiesForPage(o.id, r.destination, 2500)]);
  const list = companies ?? [];
  const { partner } = d;
  const first = partner.display_name.split(' ')[0];
  const retryQs = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === 'string') as [string, string][]).toString();
  const retryHref = `/c/${encodeURIComponent(slug)}/${encodeURIComponent(offer)}${retryQs ? `?${retryQs}` : ''}`;
  const href = (key: string) => `/go/${partner.slug}/${target.offerSlug}${subPath}?co=${encodeURIComponent(key)}&src=${encodeURIComponent(source)}`;

  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
        <Logo name={b.name} />
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted"><IconShield size={15} />Verified creator</span>
      </header>
      <main className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
        <section className="flow-card flow-rise relative mt-2 overflow-hidden rounded-[28px] px-6 pb-7 pt-8 sm:px-10">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-iris/40 via-peach/20 to-transparent" />
          <div className="relative flex items-center gap-4">
            <CreatorAvatar name={partner.display_name} sources={partner.avatars} size={64} />
            <div className="min-w-0">
              <div className="label">{first}&apos;s picks</div>
              <a href={`/c/${partner.slug}`} className="mt-1 block truncate text-[17px] font-semibold hover:underline">{partner.display_name}</a>
              {partner.socials.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
                  {partner.socials.slice(0, 3).map((s) => (
                    <span key={s.platform + s.handle} className="inline-flex items-center gap-1.5"><SourceIcon source={s.platform} size={13} />{s.handle ? '@' + s.handle : sourceLabel(s.platform)}</span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="relative mt-6">
            <span className="label">{o.vertical}</span>
            <h1 className="mt-2 text-balance text-[30px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[44px]">Best <span className="pop">{o.name.toLowerCase()}</span> picks</h1>
            <p className="mt-3 max-w-xl text-[15.5px] leading-relaxed text-muted">Compare the providers {first} recommends, then go straight to the one that fits. Each provider sets its own terms and eligibility.</p>
          </div>
        </section>

        <p className="flow-rise-2 mx-auto mt-5 max-w-2xl text-center text-[12.5px] leading-relaxed text-muted">
          <b className="font-semibold text-fg">Advertiser disclosure.</b> {partner.display_name} and {b.name} may earn a commission when you sign up through the links on this page, at no extra cost to you. Rankings reflect the advertising partner&apos;s placement. This is not financial advice.
        </p>

        {list.length > 0 ? (
          <ol className="mt-8 space-y-3" aria-label="Providers">
            {list.map((c) => {
              const logo = logoFor(c, cat);
              return (
                <li key={c.key} className="flow-card flow-offer relative overflow-hidden rounded-[22px] p-4 sm:p-5">
                  {c.rank === 1 && <span className="absolute right-0 top-0 rounded-bl-[14px] bg-ink px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-label text-pearl">Our #1 pick</span>}
                  <div className="flex items-center gap-4">
                    <span className="num w-6 shrink-0 text-center text-[15px] font-semibold text-muted">{c.rank}</span>
                    <BrandLogo name={c.name} domain={logo} size={52} rounded={14} />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-[17px] font-semibold tracking-[-0.01em]">{c.name}</h2>
                      <p className="text-[13px] text-muted">Our partner</p>
                    </div>
                    <a href={href(c.key)} rel="nofollow sponsored noopener" className="btn-primary group hidden h-11 shrink-0 px-5 sm:inline-flex" data-company={c.key}>
                      Visit site <IconArrow size={16} className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                    </a>
                  </div>
                  <a href={href(c.key)} rel="nofollow sponsored noopener" className="btn-primary mt-4 h-11 w-full sm:hidden" data-company={c.key}>Visit site</a>
                </li>
              );
            })}
          </ol>
        ) : (
          <section className="mt-8" aria-live="polite">
            <div className="flow-card rounded-[22px] p-6 text-center">
              <p className="font-semibold">Loading the latest offers…</p>
              <p className="mt-1 text-sm text-muted">This usually takes a second.</p>
              {/* Server-rendered fallback: ComparisonRefresh only retries a few times, so the visitor always has something to tap. */}
              <a href={retryHref} className="btn-ghost mt-4 inline-flex h-11 px-6 text-sm">Still waiting? Try again</a>
            </div>
            {cat.length > 0 && (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2" aria-label="Providers">
                {cat.slice(0, 8).map((c) => (
                  <li key={c.company} className="flow-card flex items-center gap-3 rounded-[18px] p-4 opacity-80">
                    <BrandLogo name={c.company} domain={c.domain} size={40} rounded={12} /><span className="font-medium">{c.company}</span>
                  </li>
                ))}
              </ul>
            )}
            <ComparisonRefresh />
          </section>
        )}

        <footer className="mt-14 space-y-2 border-t border-line/[0.08] pt-8 text-center text-[12px] leading-relaxed text-muted">
          <p>{partner.display_name} is an independent creator partner of {b.name}. Rates, approval and rewards are decided by each provider and are never guaranteed.</p>
          <p><a href={`/c/${partner.slug}`} className="underline underline-offset-2">All of {first}&apos;s picks</a> · <a href="/legal/disclosures" className="underline underline-offset-2">Disclosures</a> · <a href="/legal/privacy" className="underline underline-offset-2">Privacy</a></p>
        </footer>
      </main>
    </div>
  );
}
