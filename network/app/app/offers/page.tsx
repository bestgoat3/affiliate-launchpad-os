import { requirePartner } from '@/lib/auth';
import { offerCatalog, partnerLinks, offerCompanies, myAccessRequests } from '@/lib/partner-data';
import { linkUrls } from '@/lib/links';
import { Pill, Empty } from '@/components/ui';
import { Header } from '@/components/partner/Kit';
import CopyButton from '@/components/CopyButton';
import CompanyLogo from '@/components/CompanyLogo';
import RequestAccessButton from '@/components/RequestAccessButton';
import { fmt } from '@/lib/money';
import { estimateCompanies, per1kClicks, type CompanyEstimate } from '@/lib/estimates';
import { TYPICAL_APPROVAL } from '@/lib/offer-access';
import { getMainLink } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Offers' };

function CompanyList({ items, open = 3 }: { items: CompanyEstimate[]; open?: number }) {
  if (!items.length) return null;
  const Row = ({ e }: { e: CompanyEstimate }) => (
    <li className="flex items-center gap-3 py-2.5">
      <CompanyLogo domain={e.domain} name={e.company} size={36} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{e.company}</div>
        <div className="truncate text-xs text-muted">{e.actions.join(' · ')}</div>
      </div>
      <div className="text-right text-sm"><span className="num font-semibold">{e.label.replace(/^Est\. /, '')}</span><div className="text-[11px] uppercase tracking-wider text-muted">estimate</div></div>
    </li>
  );
  return (
    <div className="mt-4 rounded-2xl border border-line/10 bg-card/60 px-3">
      <ul className="divide-y divide-line/10">{items.slice(0, open).map((e) => <Row key={e.company} e={e} />)}</ul>
      {items.length > open && (
        <details className="group border-t border-line/10">
          <summary className="cursor-pointer list-none py-2.5 text-sm font-medium text-uv">Show all {items.length} companies</summary>
          <ul className="divide-y divide-line/10 pb-1">{items.slice(open).map((e) => <Row key={e.company} e={e} />)}</ul>
        </details>
      )}
    </div>
  );
}

export default async function Offers() {
  const { partner } = await requirePartner();
  const [cat, links, companies, requests] = await Promise.all([offerCatalog(partner.id), partnerLinks(partner.id), offerCompanies(partner.id), myAccessRequests(partner.id)]);
  const byOffer = new Map<string, any[]>();
  for (const c of companies as any[]) byOffer.set(c.offer_id, [...(byOffer.get(c.offer_id) ?? []), c]);
  const requested = new Set((requests as any[]).map((r) => r.offer_id));
  const liveIds = new Set((cat as any[]).map((o) => o.id));
  // Verticals with companies but no live link for this partner yet: requestable.
  const locked = [...byOffer.entries()].filter(([id, rows]) => !liveIds.has(id) && rows.length).map(([id, rows]) => ({ id, rows, est: estimateCompanies(rows) }))
    .sort((a, b) => (b.est[0]?.highCents ?? 0) - (a.est[0]?.highCents ?? 0));

  return (
    <>
      <Header eyebrow="Offers" title="Pick what fits" pop="your audience." sub="Every payout shown is yours to keep. Estimates are labelled; final payouts follow the advertiser's approval." />
      <p className="mb-5 max-w-3xl text-sm text-muted">
        How it works: your link opens a comparison page for the offer. Your audience picks a company there, and you earn that company&apos;s payout. The company lists below show what each one pays you.
      </p>
      {!cat.length && !locked.length && <Empty title="No offers available yet" body="The partnerships team will unlock offers for you shortly." />}

      <div className="grid gap-4 lg:grid-cols-2">
        {await Promise.all((cat as any[]).map(async (o) => {
          const main = (links as any[]).find((l) => l.offer_id === o.id && !l.sub_slug);
          const urls = main ? await linkUrls(partner.slug, o.slug, null, main.code) : null;
          const est = estimateCompanies(byOffer.get(o.id) ?? []);
          const upTo = Math.max(o.net_payout_cents ?? 0, ...est.map((e) => e.highCents));
          const k = per1kClicks({ netEpcLowCents: o.net_epc_low_cents, netEpcHighCents: o.net_epc_high_cents, estCvr: o.est_cvr, estimates: est });
          return (
            <article key={o.id} className="card flex flex-col transition-transform duration-300 hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-2"><span className="label">{o.vertical}</span><div className="flex gap-1">{o.featured && <Pill tone="uv">Featured</Pill>}<Pill>{o.payout_type}</Pill></div></div>
              <h2 className="mt-2 text-xl font-semibold">{o.name}</h2>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <div><span className="text-sm text-muted">Up to </span><span className="num text-[28px] font-semibold">{fmt(upTo)}</span><span className="ml-1 text-sm text-muted">{o.payout_is_estimate ? 'est. ' : ''}net per approval</span></div>
                {k && <div className="text-sm text-muted">Est. <span className="num font-semibold text-fg">{fmt(k.lowCents)}–{fmt(k.highCents)}</span> per 1,000 clicks</div>}
              </div>
              {k && <p className="mt-1 text-xs text-muted">Per-1,000-click estimate {k.basis}.</p>}
              <CompanyList items={est} />
              <p className="mt-4 text-sm"><b>What counts:</b> {o.conversion_event}</p>
              {o.key_points?.length > 0 && <ul className="mt-3 space-y-1 text-sm text-muted">{o.key_points.map((p: string) => <li key={p}>— {p}</li>)}</ul>}
              <details className="mt-4 rounded-xl border border-line/10 bg-card/50 p-3 text-sm">
                <summary className="cursor-pointer font-medium">Hooks, rules and disclosure</summary>
                {o.hooks?.length > 0 && <><div className="label mt-3">Hooks that work</div><ul className="mt-1 space-y-1">{o.hooks.map((h: string) => <li key={h} className="flex items-start justify-between gap-2"><span>“{h}”</span><CopyButton text={h} label="Copy" /></li>)}</ul></>}
                <div className="label mt-3">Best traffic</div><p>{(o.best_traffic ?? []).join(', ') || '—'}</p>
                <div className="label mt-3">Not allowed</div><p>{(o.banned_traffic ?? []).join(', ') || '—'}</p>
                <div className="label mt-3">Rules</div><p>{o.rules}</p>
                <div className="label mt-3">Required disclosure</div><p className="flex items-start justify-between gap-2"><span>“{o.disclosure}”</span><CopyButton text={o.disclosure} /></p>
              </details>
              <div className="mt-auto pt-5">
                {urls ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line/10 bg-card/70 p-2 pl-3">
                    <code className="min-w-0 flex-1 truncate text-sm">{urls.short}</code>
                    <CopyButton text={urls.short} label="Copy link" />
                  </div>
                ) : (
                  <form action={getMainLink}><input type="hidden" name="offer_id" value={o.id} /><button className="btn-primary btn-sm">Get my link</button></form>
                )}
              </div>
            </article>
          );
        }))}
      </div>

      {locked.length > 0 && (
        <section className="mt-12">
          <div className="label">Unlock more</div>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">Offers you can request</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">These programs are being added to the network. Request access and we&apos;ll unlock them for you, usually within {TYPICAL_APPROVAL}. You&apos;ll get an email the moment your link is ready.</p>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            {locked.map(({ id, rows, est }) => (
              <article key={id} className="card flex flex-col">
                <div className="flex items-center justify-between gap-2"><span className="label">{rows[0].vertical}</span><Pill>{rows[0].network_status === 'request' ? 'Request access' : 'Link coming soon'}</Pill></div>
                <h3 className="mt-2 text-xl font-semibold">{rows[0].offer_name}</h3>
                <div className="mt-2"><span className="text-sm text-muted">Up to </span><span className="num text-[24px] font-semibold">{fmt(est[0]?.highCents ?? 0)}</span><span className="ml-1 text-sm text-muted">est. net per approval</span></div>
                <div className="mt-3 flex -space-x-2">{est.slice(0, 6).map((e) => <CompanyLogo key={e.company} domain={e.domain} name={e.company} size={34} className="ring-2 ring-pearl" />)}</div>
                <CompanyList items={est} open={3} />
                <div className="mt-auto pt-5"><RequestAccessButton offerId={id} initial={requested.has(id)} approval={TYPICAL_APPROVAL} /></div>
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
