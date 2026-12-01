import Link from '@/components/AppLink';
import { PageHead, Pill, Empty } from '@/components/ui';
import { offerRequestInbox } from '@/lib/offer-access';
import { markOfferApplied } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Offer requests' };

export default async function OfferRequests({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const rows = await offerRequestInbox();
  return (
    <>
      <PageHead title="Offer requests" sub="Creators asking for offers you are not approved for on AdsByMoney yet. Apply on AdsByMoney, then paste the tracking link in Offers and set it live: everyone who asked is notified and gets their link automatically." />
      {sp.applied && <p className="mb-4 rounded-xl bg-aqua/50 px-4 py-2 text-sm">Marked as applied. Creators still see their request as pending until you set the offer live.</p>}
      {!rows.length && <Empty title="No open requests" body="When a creator taps Request access on an offer, it shows up here." />}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {rows.map((r: any) => (
          <article key={r.offer_id} className="card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{r.creators} creator{r.creators === 1 ? '' : 's'} want {r.name}</h2>
                <p className="mt-1 text-sm text-muted">Latest request {new Date(r.latest).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' })} PT</p>
              </div>
              {r.open > 0 ? <Pill tone="uv">{r.open} new</Pill> : <Pill>applied</Pill>}
            </div>
            <p className="mt-3 text-sm"><span className="text-muted">Who:</span> {(r.names ?? []).join(', ')}</p>
            {r.companies?.length > 0 && <p className="mt-1 text-sm"><span className="text-muted">Companies asked for:</span> {r.companies.join(', ')}</p>}
            <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-muted">
              <li>Apply for the {r.name} campaign on AdsByMoney (or ask your account manager).</li>
              <li>Once approved, open the offer and paste its tracking link.</li>
              <li>Set Network status to Live and save. Requesters are notified automatically.</li>
            </ol>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href={`/admin/offers?edit=${r.offer_id}`} className="btn-primary btn-sm">Open offer</Link>
              {r.open > 0 && <form action={markOfferApplied}><input type="hidden" name="offer_id" value={r.offer_id} /><button className="btn-ghost btn-sm">I applied on AdsByMoney</button></form>}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
