import { requirePartner } from '@/lib/auth';
import { offerCatalog, partnerLinks, offerCompanies, myAccessRequests } from '@/lib/partner-data';
import { linkUrls } from '@/lib/links';
import { Empty } from '@/components/ui';
import QRCode from 'qrcode';
import OffersExplorer, { type ExplorerOffer } from '@/components/partner/OffersExplorer';
import { Header } from '@/components/partner/Kit';
import CompanyLogo from '@/components/CompanyLogo';
import RequestAccessButton from '@/components/RequestAccessButton';
import { fmt } from '@/lib/money';
import { estimateCompanies, per1kClicks, type CompanyEstimate } from '@/lib/estimates';
import { TYPICAL_APPROVAL } from '@/lib/offer-access';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Offers' };

export default async function Offers() {
  const { partner } = await requirePartner();
  const [cat, links, companies, requests] = await Promise.all([offerCatalog(partner.id), partnerLinks(partner.id), offerCompanies(partner.id), myAccessRequests(partner.id)]);
  const byOffer = new Map<string, any[]>();
  for (const c of companies as any[]) byOffer.set(c.offer_id, [...(byOffer.get(c.offer_id) ?? []), c]);
  const requested = new Set((requests as any[]).map((r) => r.offer_id));
  const liveIds = new Set((cat as any[]).map((o) => o.id));
  // Verticals with companies but no live link for this partner yet: requestable.
  const locked = [...byOffer.entries()].filter(([id, rows]) => !liveIds.has(id) && rows.length && rows[0].network_status === 'request').map(([id, rows]) => ({ id, rows, est: estimateCompanies(rows) }))
    .sort((a, b) => (b.est[0]?.highCents ?? 0) - (a.est[0]?.highCents ?? 0));

  const offers: ExplorerOffer[] = await Promise.all((cat as any[]).map(async (o) => {
    const main = (links as any[]).find((l) => l.offer_id === o.id && !l.sub_slug);
    const urls = main && o.link_ready ? await linkUrls(partner.slug, o.slug, null, main.code) : null;
    const est = estimateCompanies(byOffer.get(o.id) ?? []);
    const upTo = Math.max(o.net_payout_cents ?? 0, ...est.map((e) => e.highCents));
    const k = per1kClicks({ netEpcLowCents: o.net_epc_low_cents, netEpcHighCents: o.net_epc_high_cents, estCvr: o.est_cvr, estimates: est });
    return {
      id: o.id, name: o.name, vertical: o.vertical, payoutType: o.payout_type, featured: !!o.featured,
      upToCents: upTo, upToLabel: fmt(upTo), estimate: !!o.payout_is_estimate,
      per1k: k && upTo > 0 ? `${fmt(k.lowCents)}–${fmt(k.highCents)}` : null, per1kHigh: upTo > 0 ? (k?.highCents ?? 0) : 0, per1kBasis: k?.basis ?? null,
      event: o.conversion_event ?? '', points: o.key_points ?? [], hooks: o.hooks ?? [], best: o.best_traffic ?? [], banned: o.banned_traffic ?? [],
      rules: o.rules ?? '', disclosure: o.disclosure ?? '',
      companies: est.map((e) => ({ company: e.company, domain: e.domain, actions: e.actions, label: e.label, highCents: e.highCents })),
      linkReady: !!o.link_ready,
      link: urls ? { short: urls.short, qr: await QRCode.toDataURL(urls.short, { margin: 1, width: 160, color: { dark: '#0E0B1A', light: '#FFFFFF' } }) } : null,
    };
  }));

  return (
    <>
      <Header eyebrow="Offers" title="Pick what fits" pop="your audience." sub="Every payout shown is yours to keep. Estimates are labelled; final payouts follow the advertiser's approval." />
      {!offers.length && !locked.length && <Empty title="No offers available yet" body="The partnerships team will unlock offers for you shortly." />}
      {offers.length > 0 && <OffersExplorer offers={offers} />}

      {locked.length > 0 && (
        <section className="mt-10 rounded-3xl border border-line/10 bg-card/60 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold tracking-tight">Request more offers</h2>
            <span className="text-xs text-muted">Typical approval: {TYPICAL_APPROVAL}</span>
          </div>
          <ul className="mt-4 flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none]">
            {locked.map(({ id, rows, est }) => (
              <li key={id} className="flex w-[260px] shrink-0 flex-col gap-3 rounded-2xl border border-line/10 bg-pearl/60 p-4 dark:bg-ink/40">
                <div className="flex items-center gap-3">
                  <div className="flex -space-x-2">{est.slice(0, 3).map((e) => <CompanyLogo key={e.company} domain={e.domain} name={e.company} size={28} className="ring-2 ring-pearl" />)}</div>
                  <div className="min-w-0"><div className="truncate text-sm font-semibold">{rows[0].offer_name}</div><div className="text-xs text-muted">Up to <span className="num font-semibold text-fg">{fmt(est[0]?.highCents ?? 0)}</span> est.</div></div>
                </div>
                <RequestAccessButton offerId={id} initial={requested.has(id)} approval={TYPICAL_APPROVAL} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
