import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { after } from 'next/server';
import type { Metadata } from 'next';
import { Aurora, Logo } from '@/components/ui';
import { SourceIcon, sourceLabel } from '@/components/SourceIcon';
import CreatorAvatar from '@/components/CreatorAvatar';
import BrandLogo from '@/components/flows/BrandLogo';
import { IconArrow, IconShield } from '@/components/flows/Icons';
import '@/components/flows/flows.css';
import { q } from '@/lib/db';
import { brand } from '@/lib/settings';
import { loadCreatorPage, recordPageEvent } from '@/lib/creator-page';
import { classifySource } from '@/lib/sources';
import { ownHosts } from '@/lib/tracking';
import { offerMode } from '@/lib/comparison';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const d = await loadCreatorPage(slug.toLowerCase());
  if (!d) return { title: 'Not found', robots: { index: false } };
  // Share previews (iMessage, WhatsApp, X...): a per-creator card. Neutral copy only, never payouts.
  const name = d.partner.display_name;
  const title = `${name}'s picks · Noblevant`;
  const description = `The money tools ${name} recommends, side by side. Compare options and pick what fits you.`;
  const path = `/c/${encodeURIComponent(d.partner.slug)}`;
  const image = { url: `/og/c/${encodeURIComponent(d.partner.slug)}`, width: 1200, height: 630, alt: `${name}'s picks on Noblevant` };
  return {
    title: { absolute: title }, description, robots: { index: false }, alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: 'Noblevant', type: 'profile', images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  };
}

/** Up to 4 provider brands per offer, for the logo row on each card (names and domains only; never payouts). */
async function providers(offerIds: string[]): Promise<Map<string, { company: string; domain: string }[]>> {
  const m = new Map<string, { company: string; domain: string }[]>();
  if (!offerIds.length) return m;
  try {
    const rows = await q<{ offer_id: string; company: string; domain: string }>(
      `select offer_id, company, domain from (
         select distinct on (offer_id, company) offer_id, company, domain, featured, gross_payout_cents from offer_companies
         where visible and offer_id = any($1::uuid[]) order by offer_id, company, featured desc, gross_payout_cents desc nulls last) x
       order by offer_id, featured desc, gross_payout_cents desc nulls last, company`, [offerIds]);
    for (const r of rows) { const list = m.get(r.offer_id) ?? []; if (list.length < 4) list.push({ company: r.company, domain: r.domain }); m.set(r.offer_id, list); }
  } catch { /* catalog not loaded yet: cards render without the logo row */ }
  return m;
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
  const prov = await providers(offers.map((o) => o.id));
  // Offers whose link lands on a comparison page open the creator's own branded comparison page.
  // (Unknown yet = the normal link, which forwards there anyway once resolved.)
  const dest = new Map((await q<{ id: string; destination_url: string; destination_mode: string | null }>(
    `select id, destination_url, destination_mode from offers where id = any($1::uuid[])`, [offers.map((o) => o.id)])).map((r) => [r.id, r]));
  const comparison = new Set<string>();
  for (const o of offers) { const r = dest.get(o.id); if (r && (await offerMode(o.id, r.destination_url, r.destination_mode, { allowNetwork: false })) === 'comparison') comparison.add(o.id); }
  const first = partner.display_name.split(' ')[0];
  const primary = partner.socials[0];

  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
        <Logo name={b.name} />
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted"><IconShield size={15} />Verified creator</span>
      </header>
      <main className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
        {/* Profile header */}
        <section className="flow-card flow-rise relative mt-2 overflow-hidden rounded-[28px] px-6 pb-8 pt-10 text-center sm:px-10 sm:pt-12">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-iris/40 via-peach/20 to-transparent" />
          <div className="relative flex flex-col items-center">
            <CreatorAvatar name={partner.display_name} sources={partner.avatars} size={112} />
            <div className="mt-5 label">{primary ? `${sourceLabel(primary.platform)} creator` : 'Creator'}</div>
            <h1 className="mt-2 text-balance text-[36px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[52px]">{partner.display_name}</h1>
            <p className="mt-3 max-w-md text-pretty text-[16.5px] leading-relaxed text-muted">The money tools {first} actually recommends. Tap any card to see if it fits you.</p>
            {partner.socials.length > 0 && (
              <ul className="mt-6 flex flex-wrap justify-center gap-2" aria-label="Social profiles">
                {partner.socials.map((s) => (
                  <li key={s.platform + s.handle}>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noopener noreferrer me" className="inline-flex items-center gap-2 rounded-full border border-line/12 bg-card/90 px-4 py-2 text-[14px] font-medium shadow-[0_1px_2px_rgb(14_11_26/.05)] transition hover:-translate-y-0.5 hover:border-uv/40 motion-reduce:transition-none">
                        <SourceIcon source={s.platform} size={16} /><span>{s.handle ? '@' + s.handle : sourceLabel(s.platform)}</span><span className="sr-only"> on {sourceLabel(s.platform)}</span>
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-2 rounded-full border border-line/12 bg-card/90 px-4 py-2 text-[14px] font-medium">
                        <SourceIcon source={s.platform} size={16} /><span>@{s.handle}</span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <p className="flow-rise-2 mx-auto mt-6 max-w-2xl text-center text-[12.5px] leading-relaxed text-muted">
          <b className="font-semibold text-fg">Advertiser disclosure.</b> {partner.display_name} earns a commission when you sign up through the links on this page, at no extra cost to you. Offers, terms and eligibility are set by each provider. This is not financial advice.
        </p>

        {/* Offers */}
        <div className="mt-12 flex items-end justify-between gap-3">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] sm:text-[26px]">{first}&apos;s <span className="pop">picks</span></h2>
          <span className="text-[13px] text-muted">{offers.length} {offers.length === 1 ? 'pick' : 'picks'}</span>
        </div>
        <section className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2" aria-label="Recommended offers">
          {offers.map((o, i) => {
            const logos = prov.get(o.id) ?? [];
            // Only the first two featured offers wear the badge: when every card says "Top pick", none stands out.
            const topPick = o.featured && offers.slice(0, i).filter((x) => x.featured).length < 2;
            return (
              <article key={o.id} className="flow-card flow-offer flex min-w-0 flex-col rounded-[22px] p-5 sm:p-6 [overflow-wrap:anywhere]">
                <div className="flex items-center justify-between gap-3">
                  <span className="label">{o.vertical}</span>
                  {topPick && <span className="rounded-full bg-ink px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-label text-pearl">Top pick</span>}
                </div>
                <h3 className="mt-3 text-[19px] font-semibold leading-snug tracking-[-0.01em]">{o.name}</h3>
                {logos.length > 0 && (
                  <div className="mt-3 flex min-w-0 items-center gap-2" role="group" aria-label="Providers">
                    <div className="flex shrink-0 -space-x-1.5">{logos.map((l) => <BrandLogo key={l.company} name={l.company} domain={l.domain} size={30} rounded={9} />)}</div>
                    <span className="min-w-0 truncate text-[12.5px] text-muted">{logos.map((l) => l.company).slice(0, 2).join(', ')}{logos.length > 2 ? ' and more' : ''}</span>
                  </div>
                )}
                <ul className="mt-4 flex-1 space-y-2 text-[14px] leading-snug text-muted">
                  {o.key_points.map((k) => <li key={k} className="flex gap-2.5"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-uv" />{k}</li>)}
                </ul>
                <a href={comparison.has(o.id) ? `/c/${partner.slug}/${o.slug}?src=${source}` : `/c/${partner.slug}/go/${o.slug}?src=${source}`} rel="nofollow sponsored" className="btn-primary group mt-6 h-12 w-full" data-offer={o.slug}>
                  {comparison.has(o.id) ? 'Compare providers' : 'Check it out'} <IconArrow size={17} className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                </a>
              </article>
            );
          })}
        </section>
        {offers.length === 0 && <p className="mt-8 text-center text-muted">New picks are coming soon.</p>}

        <footer className="mt-14 space-y-2 border-t border-line/[0.08] pt-8 text-center text-[12px] leading-relaxed text-muted">
          <p>{partner.display_name} is an independent creator partner of {b.name}. Rates, approval and rewards are decided by each provider and are never guaranteed.</p>
          <p><a href="/legal/disclosures" className="underline underline-offset-2">Disclosures</a> · <a href="/legal/privacy" className="underline underline-offset-2">Privacy</a> · <a href="/legal/terms" className="underline underline-offset-2">Terms</a></p>
        </footer>
      </main>
    </div>
  );
}
