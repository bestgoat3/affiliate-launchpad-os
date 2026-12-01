import { landingData } from '@/lib/public';
import { landingCatalogLive, type CatalogVertical } from '@/lib/landing-catalog';
import { fmt } from '@/lib/money';

export const GUIDES_UPDATED = '2026-12-01';

/** Live catalog for guide pages (net payouts at the default cut; gross and the cut are never exposed). */
export async function guideData() {
  const { brand, cutPct } = await landingData();
  const cat = await landingCatalogLive(Math.round(cutPct * 100));
  return { brand, cat };
}

export function rowsFor(verticals: CatalogVertical[]) {
  return verticals.map((v) => {
    const seen = new Set<string>();
    const brands = v.companies
      .filter((c) => { const k = c.domain; if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 3).map((c) => c.name.replace(/\s*\(.*\)$/, '')).join(', ');
    return { name: v.name, brands, count: v.count, upTo: v.upToNetCents ? fmt(v.upToNetCents) : 'Rev share' };
  });
}

export const BUSINESS_VERTICALS = /business|llc|small business|payroll|insurance/i;
