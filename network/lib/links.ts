import { q, one } from './db';
import { shortCode, slugify, clearLinkCache } from './tracking';
import { linkBase, appUrl } from './settings';

/** Creates (or returns) a partner link. subLabel null = the partner's main link for the offer. */
export async function createLink(partnerId: string, offerId: string, subLabel: string | null, label?: string): Promise<{ id: string; code: string }> {
  const sub = subLabel ? slugify(subLabel) || null : null;
  const existing = await one(`select id, code from links where partner_id=$1 and offer_id=$2 and sub_slug is not distinct from $3`, [partnerId, offerId, sub]);
  if (existing) return existing as any;
  for (let i = 0; i < 5; i++) {
    try {
      const r = (await q(`insert into links(partner_id, offer_id, label, sub_slug, code) values ($1,$2,$3,$4,$5) returning id, code`,
        [partnerId, offerId, (label ?? subLabel ?? 'Main link').slice(0, 60), sub, shortCode()]))[0];
      clearLinkCache();
      return r as any;
    } catch (e: any) { if (!/code/.test(String(e?.message))) throw e; }
  }
  throw new Error('could not create link');
}

export async function linkUrls(partnerSlug: string, offerSlug: string, subSlug: string | null, code: string) {
  const base = await linkBase();
  return { full: `${base}/${partnerSlug}/${offerSlug}${subSlug ? '/' + subSlug : ''}`, short: `${appUrl()}/l/${code}` };
}
