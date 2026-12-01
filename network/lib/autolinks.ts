import { q } from './db';
import { createLink, linkUrls } from './links';

/** Sub-link every partner gets per offer, used on their public creator page. */
export const PROFILE_SUB = 'Profile page';

/** Offers a partner can promote right now: visible, has a destination, inside their offer access. */
async function accessibleOffers(partnerId: string) {
  return q<{ id: string; slug: string; name: string }>(`select o.id, o.slug, o.name from offers o join partners p on p.id=$1
    where o.visible and o.destination_url <> '' and (p.offer_access is null or p.offer_access ? o.id::text) order by o.sort, o.name`, [partnerId]);
}

/** Idempotent: main link + "Profile page" sub-link for every accessible offer. */
export async function ensureDefaultLinks(partnerId: string): Promise<{ offer: string; full: string; short: string }[]> {
  const p = (await q<{ slug: string }>(`select slug from partners where id=$1`, [partnerId]))[0];
  if (!p) return [];
  const out: { offer: string; full: string; short: string }[] = [];
  for (const o of await accessibleOffers(partnerId)) {
    const main = await createLink(partnerId, o.id, null, 'Main link');
    await createLink(partnerId, o.id, PROFILE_SUB, PROFILE_SUB);
    const u = await linkUrls(p.slug, o.slug, null, main.code);
    out.push({ offer: o.name, ...u });
  }
  return out;
}

/** A new or re-enabled offer: give every active partner with access their default links. */
export async function ensureLinksForOffer(offerId: string): Promise<number> {
  const o = (await q<{ visible: boolean; destination_url: string }>(`select visible, destination_url from offers where id=$1`, [offerId]))[0];
  if (!o?.visible || !o.destination_url) return 0;
  const partners = await q<{ id: string }>(`select id from partners where status='active' and (offer_access is null or offer_access ? $1)`, [offerId]);
  for (const p of partners) {
    await createLink(p.id, offerId, null, 'Main link');
    await createLink(p.id, offerId, PROFILE_SUB, PROFILE_SUB);
  }
  return partners.length;
}
