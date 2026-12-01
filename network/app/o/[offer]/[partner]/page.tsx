import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { Aurora, Logo } from '@/components/ui';
import BrandLogo from '@/components/flows/BrandLogo';
import { IconArrow, IconShield, IconCheck } from '@/components/flows/Icons';
import '@/components/flows/flows.css';
import { one, q } from '@/lib/db';
import { brand } from '@/lib/settings';
import { headers } from 'next/headers';
import { classifySource } from '@/lib/sources';
import { ownHosts } from '@/lib/tracking';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: Promise<{ offer: string; partner: string }> }): Promise<Metadata> {
  const { offer, partner } = await params;
  const r = await one<{ offer: string; creator: string }>(`select o.name offer, p.display_name creator from offers o, partners p
    where o.slug=$1 and p.slug=$2 and o.visible and p.status='active'`, [offer, partner]).catch(() => null);
  if (!r) return { title: 'Offer', robots: { index: false } };
  return { title: `${r.offer} · ${r.creator}'s pick`, description: `${r.creator} recommends ${r.offer}. See the details and continue to the provider.`, robots: { index: false } };
}

// Branded bridge page per partner and offer: key points, providers, disclosure, and a tracked button.
export default async function Bridge({ params, searchParams }: { params: Promise<{ offer: string; partner: string }>; searchParams: Promise<Record<string, string>> }) {
  const { offer, partner } = await params;
  const sp = await searchParams;
  const h = await headers();
  const source = classifySource({ utmSource: sp.utm_source, src: sp.src, ua: h.get('user-agent'), referrer: h.get('referer'), ownHosts: ownHosts() });
  const r = await one(`select o.id offer_id, o.name, o.vertical, o.key_points, o.disclosure, o.conversion_event, p.id partner_id, p.display_name
    from offers o join partners p on p.slug=$2 where o.slug=$1 and o.visible and offer_link_ready(o) and p.status='active' and (p.offer_access is null or p.offer_access ? o.id::text)`, [offer.toLowerCase(), partner.toLowerCase()]);
  if (!r) notFound();
  after(() => q(`insert into page_events(partner_id, offer_id, kind, source, page) values ($1,$2,'view',$3,'bridge')`, [r.partner_id, r.offer_id, source]).catch(() => undefined));
  const b = await brand();
  const logos = await q<{ company: string; domain: string }>(
    `select company, domain from (select distinct on (company) company, domain, featured, gross_payout_cents from offer_companies where visible and offer_id=$1
       order by company, featured desc, gross_payout_cents desc nulls last) x order by featured desc, gross_payout_cents desc nulls last, company limit 6`, [r.offer_id]).catch(() => []);
  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-xl items-center justify-between px-4">
        <Logo name={b.name} />
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted"><IconShield size={15} />Shared by {r.display_name}</span>
      </header>
      <main className="mx-auto max-w-xl px-4 pb-16 pt-4">
        <article className="flow-card flow-rise overflow-hidden rounded-[26px]">
          <div className="border-b border-line/[0.07] bg-gradient-to-br from-iris/25 via-transparent to-peach/15 px-6 pb-6 pt-7 sm:px-8">
            <span className="label">{r.vertical}</span>
            <h1 className="mt-3 text-balance text-[32px] font-semibold leading-[1.05] tracking-[-0.025em] sm:text-[40px]">{r.name}</h1>
            {logos.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Providers">
                {logos.map((l) => <BrandLogo key={l.company} name={l.company} domain={l.domain} size={34} />)}
                <span className="ml-1 text-[12.5px] text-muted">Compare top providers</span>
              </div>
            )}
          </div>
          <div className="px-6 pb-7 pt-6 sm:px-8">
            <ul className="space-y-3 text-[15.5px]">
              {(r.key_points ?? []).map((k: string) => <li key={k} className="flex gap-3"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-uv/10 text-uv"><IconCheck size={13} /></span>{k}</li>)}
            </ul>
            <a href={`/o/${offer}/${partner}/go?src=${source}`} className="btn-primary group mt-8 h-12 w-full text-[15.5px]" rel="nofollow sponsored">
              Continue to {r.name} <IconArrow size={17} className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </a>
            <p className="mt-3 text-center text-[12px] text-muted">Opens the provider&apos;s secure site.</p>
          </div>
        </article>
        <p className="mt-6 text-[12px] leading-relaxed text-muted"><b className="font-semibold text-fg">Disclosure.</b> {r.display_name} may earn a commission if you sign up through this page. {r.disclosure} Offers, terms, and eligibility are set by the provider. Not financial advice.</p>
      </main>
    </div>
  );
}
