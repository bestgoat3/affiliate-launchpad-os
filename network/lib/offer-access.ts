// Offers the owner isn't approved for on the network yet ("request" status). Creators can ask for access;
// the owner sees demand in Admin -> Offer requests, applies on AdsByMoney, and when the offer goes live
// every requester is notified (in-app + email) and gets their links automatically.
import { q, one } from './db';
import { alertOwner, sendEmail } from './email';
import { ensureLinksForOffer } from './autolinks';

export const TYPICAL_APPROVAL = '3–5 business days';

export async function requestOfferAccess(partnerId: string, offerId: string, company?: string | null): Promise<'created' | 'exists' | 'live' | 'invalid'> {
  const offer = await one<{ name: string; network_status: string; visible: boolean; redirect_to_offer_id: string | null }>(`select name, network_status, visible, redirect_to_offer_id from offers where id=$1`, [offerId]);
  if (!offer || offer.redirect_to_offer_id) return 'invalid'; // retired offers can't be requested
  if (offer.network_status === 'live' && offer.visible) return 'live';
  const p = await one<{ status: string; display_name: string; offer_access: string[] | null }>(`select status, display_name, offer_access from partners where id=$1`, [partnerId]);
  if (!p || p.status === 'removed') return 'invalid';
  if (p.offer_access && !p.offer_access.includes(offerId)) return 'invalid';
  const co = company ? company.slice(0, 120) : null;
  const ins = await q(`insert into offer_access_requests(partner_id, offer_id, company) values ($1,$2,$3)
    on conflict (partner_id, offer_id, coalesce(company, '')) do nothing returning id`, [partnerId, offerId, co]);
  if (!ins.length) return 'exists';
  const n = await one<{ n: string }>(`select count(distinct partner_id) n from offer_access_requests where offer_id=$1 and status in ('requested','applied')`, [offerId]);
  await alertOwner(`${n?.n ?? 1} creator${Number(n?.n) === 1 ? '' : 's'} want ${offer.name}`,
    `${p.display_name} requested ${offer.name}${co ? ` (${co})` : ''}. Apply for it on AdsByMoney, then paste the tracking link in Admin -> Offers and set it live. Everyone who asked is notified automatically.`).catch(() => undefined);
  return 'created';
}

export async function offerRequestInbox() {
  return q(`select o.id offer_id, o.name, o.slug, o.network_status,
      count(distinct r.partner_id)::int creators,
      count(*) filter (where r.status='requested')::int open,
      max(r.created_at) latest,
      array_agg(distinct p.display_name) names,
      array_remove(array_agg(distinct r.company), null) companies
    from offer_access_requests r join offers o on o.id=r.offer_id join partners p on p.id=r.partner_id
    where r.status in ('requested','applied')
    group by o.id order by creators desc, latest desc`);
}

export async function openRequestCount(): Promise<number> {
  const r = await one<{ n: string }>(`select count(distinct offer_id) n from offer_access_requests where status in ('requested','applied')`);
  return Number(r?.n ?? 0);
}

export async function markRequestsApplied(offerId: string): Promise<void> {
  await q(`update offer_access_requests set status='applied', updated_at=now() where offer_id=$1 and status='requested'`, [offerId]);
}

/** Call after an offer is saved. If it is now live with a link, notify everyone who asked (once) and make sure they have links. */
export async function notifyOfferLive(offerId: string): Promise<number> {
  const o = await one<{ name: string; slug: string; network_status: string; visible: boolean }>(`select name, slug, network_status, visible from offers where id=$1`, [offerId]);
  if (!o || o.network_status !== 'live' || !o.visible) return 0;
  await ensureLinksForOffer(offerId);
  const reqs = await q<{ id: string; partner_id: string; email: string; is_demo: boolean; display_name: string }>(`select r.id, r.partner_id, p.email, p.is_demo, p.display_name from offer_access_requests r
    join partners p on p.id=r.partner_id where r.offer_id=$1 and r.notified_at is null and r.status in ('requested','applied') and p.status <> 'removed'`, [offerId]);
  for (const r of reqs) {
    const claimed = await q(`update offer_access_requests set status='approved', notified_at=now(), updated_at=now() where id=$1 and notified_at is null returning id`, [r.id]);
    if (!claimed.length) continue;
    await q(`insert into notifications(partner_id, kind, title, body) values ($1,'offer_live',$2,$3)`,
      [r.partner_id, `${o.name} is live`, 'You asked for it, it is unlocked. Your link is ready on the Offers page.']);
    if (!r.is_demo) {
      await sendEmail('offer_live', r.email, { offer: o.name, name: r.display_name }, offerId).catch(() => undefined);
    }
  }
  return reqs.length;
}
