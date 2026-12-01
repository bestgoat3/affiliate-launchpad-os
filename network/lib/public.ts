import { q } from './db';
import { netFor } from './money';
import { getSetting, cohortStatus, brand } from './settings';

export interface PublicOffer { slug: string; name: string; vertical: string; payout_type: string; netCents: number | null; points: string[]; cvr: number; featured: boolean }

/** Public offer list. Estimated payouts are NEVER exposed here: netCents is null unless the payout is confirmed. */
export async function publicOffers(): Promise<PublicOffer[]> {
  const cut = await getSetting<number>('default_cut_bps');
  const rows = await q(`select slug, name, vertical, payout_type, gross_payout_cents, payout_is_estimate, key_points, est_cvr, featured from offers where visible order by featured desc, sort, name`);
  return rows.map((r) => ({
    slug: r.slug, name: r.name, vertical: r.vertical, payout_type: r.payout_type,
    netCents: r.payout_is_estimate ? null : netFor(r.gross_payout_cents, cut), points: r.key_points, cvr: Number(r.est_cvr), featured: r.featured,
  }));
}

export async function landingData() {
  const [b, offers, cohort, booking, tiers, cut] = await Promise.all([brand(), publicOffers(), cohortStatus(), getSetting<string>('booking_url'), getSetting<any[]>('tiers'), getSetting<number>('default_cut_bps')]);
  return { brand: b, offers, cohort, booking, tiers, cutPct: cut / 100 };
}
