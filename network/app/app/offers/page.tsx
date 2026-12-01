import { requirePartner } from '@/lib/auth';
import { offerCatalog, partnerLinks } from '@/lib/partner-data';
import { linkUrls } from '@/lib/links';
import { Pill, Empty } from '@/components/ui';
import { Header } from '@/components/partner/Kit';
import CopyButton from '@/components/CopyButton';
import { fmt } from '@/lib/money';
import { getMainLink } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Offers' };

export default async function Offers() {
  const { partner } = await requirePartner();
  const [cat, links] = await Promise.all([offerCatalog(partner.id), partnerLinks(partner.id)]);
  return (
    <>
      <Header eyebrow="Offers" title="Pick what fits" pop="your audience." sub="Every payout shown is yours to keep. “est.” means the advertiser hasn’t confirmed the exact rate yet." />
      {!cat.length && <Empty title="No offers available yet" body="The partnerships team will unlock offers for you shortly." />}
      <div className="grid gap-4 lg:grid-cols-2">
        {await Promise.all(cat.map(async (o: any) => {
          const main = links.find((l: any) => l.offer_id === o.id && !l.sub_slug);
          const urls = main ? await linkUrls(partner.slug, o.slug, null, main.code) : null;
          return (
            <article key={o.id} className="card flex flex-col transition-transform duration-300 hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-2"><span className="label">{o.vertical}</span><div className="flex gap-1">{o.featured && <Pill tone="uv">Featured</Pill>}<Pill>{o.payout_type}</Pill></div></div>
              <h2 className="mt-2 text-xl font-semibold">{o.name}</h2>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <div><span className="num text-[34px] font-semibold tracking-[-0.04em]">{fmt(o.net_payout_cents)}</span><span className="ml-1 text-sm text-muted">{o.payout_is_estimate ? 'est. ' : ''}you earn per approval</span></div>
                {o.net_epc_high_cents != null && <div className="text-sm text-muted">Est. <span className="num font-semibold text-fg">{fmt(o.net_epc_low_cents, { cents: true })}–{fmt(o.net_epc_high_cents, { cents: true })}</span> net per click</div>}
              </div>
              <p className="mt-3 text-sm"><b>What counts:</b> {o.conversion_event}</p>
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
    </>
  );
}
