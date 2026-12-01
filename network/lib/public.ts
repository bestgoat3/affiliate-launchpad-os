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

// ================= Public catalog (landing page) =================
// Net payouts at the DEFAULT cut only. Gross payouts and the cut itself are never returned.
export interface PublicCompany { company: string; domain: string; action: string; netCents: number | null; netPct: number | null; featured: boolean }
export interface PublicVertical { slug: string; name: string; vertical: string; upToNetCents: number; companyCount: number; hasLink: boolean; companies: PublicCompany[] }
export interface PublicCatalog {
  verticals: PublicVertical[];
  totals: { companies: number; verticals: number; brands: number };
  featured: (PublicCompany & { offerSlug: string; offerName: string })[];
}

export async function publicCatalog(): Promise<PublicCatalog> {
  const cut = await getSetting<number>('default_cut_bps');
  const rows = await q(`select o.slug, o.name offer_name, o.vertical, o.sort osort, (o.visible and o.destination_url <> '') has_link,
      c.company, c.domain, c.action, c.gross_payout_cents, c.revshare_pct, c.featured, c.sort
    from offer_companies c join offers o on o.id = c.offer_id
    where c.visible order by o.sort, o.name, c.sort, c.company`);
  const byOffer = new Map<string, PublicVertical>();
  const featured: PublicCatalog['featured'] = [];
  for (const r of rows) {
    const netCents = r.gross_payout_cents == null ? null : netFor(Number(r.gross_payout_cents), cut);
    const netPct = r.revshare_pct == null ? null : Math.round(Number(r.revshare_pct) * (10000 - cut)) / 10000;
    const co: PublicCompany = { company: r.company, domain: r.domain, action: r.action, netCents, netPct, featured: r.featured };
    let v = byOffer.get(r.slug);
    if (!v) { v = { slug: r.slug, name: r.offer_name, vertical: r.vertical, upToNetCents: 0, companyCount: 0, hasLink: r.has_link, companies: [] }; byOffer.set(r.slug, v); }
    v.companies.push(co);
    v.upToNetCents = Math.max(v.upToNetCents, netCents ?? 0);
    if (r.featured && netCents) featured.push({ ...co, offerSlug: r.slug, offerName: r.offer_name });
  }
  const verticals = [...byOffer.values()];
  for (const v of verticals) v.companyCount = new Set(v.companies.map((c) => c.company)).size;
  // One card per brand in the featured strip, best payout first.
  const seen = new Set<string>();
  const topFeatured = featured.sort((a, b) => (b.netCents ?? 0) - (a.netCents ?? 0)).filter((f) => !seen.has(f.company) && seen.add(f.company));
  return {
    verticals: verticals.sort((a, b) => b.upToNetCents - a.upToNetCents),
    totals: { companies: rows.length, verticals: verticals.length, brands: new Set(rows.map((r) => r.company)).size },
    featured: topFeatured,
  };
}
