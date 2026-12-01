import fs from 'node:fs';
import path from 'node:path';
import { netFor } from './money';

// Public view of the advertiser catalog (config/catalog.json): NET amounts only, per the partner's default cut.
// Never exposes the gross payout or the cut itself.

export interface CatalogCompany { name: string; domain: string; action: string; netCents: number | null; netPct: number | null; vertical: string }
export interface CatalogVertical { key: string; name: string; short: string; upToNetCents: number; count: number; companies: CatalogCompany[] }
export interface LandingCatalog { totals: { offers: number; verticals: number; brands: number; maxNetCents: number }; verticals: CatalogVertical[]; featured: CatalogCompany[]; logoWall: { name: string; domain: string }[] }

interface RawCompany { company: string; domain: string; action: string; payout?: number; pct?: number }
interface RawVertical { vertical: string; companies: RawCompany[] }

const SHORT: Record<string, string> = {
  'Business Registration Services': 'Business', 'Small Business Loans': 'Business loans', 'Business Insurance': 'Insurance',
  'Savings Accounts': 'Banking', 'Credit Cards': 'Credit cards', 'Personal Loans': 'Loans', 'Bad Credit Loans': 'Loans',
  'Gold IRAs': 'Gold IRAs', 'Credit Repair': 'Credit repair', 'Make Money': 'Make money', 'Paid Surveys': 'Make money',
};

let cache: { at: number; cut: number; data: LandingCatalog } | null = null;

function readRaw(): RawVertical[] {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config', 'catalog.json'), 'utf8'));
    return Array.isArray(j?.verticals) ? j.verticals : [];
  } catch { return []; }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

type Row = { vertical: string; name: string; domain: string; action: string; netCents: number | null; netPct: number | null };

/** Rows from config/catalog.json, converted to NET at the given cut. */
function jsonRows(cutBps: number): Row[] {
  const out: Row[] = [];
  for (const v of readRaw()) for (const c of v.companies ?? []) {
    out.push({ vertical: v.vertical, name: c.company, domain: c.domain, action: c.action,
      netCents: typeof c.payout === 'number' && c.payout > 0 ? netFor(Math.round(c.payout * 100), cutBps) : null,
      netPct: typeof c.pct === 'number' ? Math.round(c.pct * (10000 - cutBps) / 100) / 100 : null });
  }
  return out;
}

function assemble(rows: Row[]): LandingCatalog {
  const byName = new Map<string, CatalogVertical>();
  for (const r of rows) {
    if (!r.netCents && r.netPct == null) continue; // $0 / unpriced rows are not shown publicly
    const key = slug(r.vertical);
    const cur = byName.get(key) ?? { key, name: r.vertical, short: SHORT[r.vertical] ?? r.vertical, upToNetCents: 0, count: 0, companies: [] };
    cur.companies.push({ name: r.name, domain: r.domain, action: r.action, netCents: r.netCents, netPct: r.netPct, vertical: r.vertical });
    cur.count++;
    if (r.netCents && r.netCents > cur.upToNetCents) cur.upToNetCents = r.netCents;
    byName.set(key, cur);
  }
  const verticals = [...byName.values()].filter((v) => v.count > 0)
    .map((v) => ({ ...v, companies: [...v.companies].sort((a, b) => (b.netCents ?? 0) - (a.netCents ?? 0)) }))
    .sort((a, b) => b.upToNetCents - a.upToNetCents);
  const all = verticals.flatMap((v) => v.companies);
  // Featured: best payout per brand domain, spread across categories.
  const seen = new Set<string>(); const perVertical = new Map<string, number>(); const featured: CatalogCompany[] = [];
  for (const c of [...all].filter((c) => c.netCents).sort((a, b) => (b.netCents ?? 0) - (a.netCents ?? 0))) {
    if (seen.has(c.domain) || (perVertical.get(c.vertical) ?? 0) >= 2) continue;
    seen.add(c.domain); perVertical.set(c.vertical, (perVertical.get(c.vertical) ?? 0) + 1); featured.push(c);
    if (featured.length === 9) break;
  }
  const wallSeen = new Set<string>(); const logoWall: { name: string; domain: string }[] = [];
  for (const c of [...all].sort((a, b) => (b.netCents ?? 0) - (a.netCents ?? 0))) {
    if (wallSeen.has(c.domain)) continue;
    wallSeen.add(c.domain);
    logoWall.push({ name: brandName(c.name), domain: c.domain });
  }
  const data: LandingCatalog = {
    totals: { offers: all.length, verticals: verticals.length, brands: wallSeen.size, maxNetCents: Math.max(0, ...all.map((c) => c.netCents ?? 0)) },
    verticals, featured, logoWall,
  };
  return data;
}

/** Sync fallback: catalog from config/catalog.json. */
export function landingCatalog(cutBps: number): LandingCatalog {
  if (cache && cache.cut === cutBps && Date.now() - cache.at < 5 * 60_000) return cache.data;
  const data = assemble(jsonRows(cutBps));
  cache = { at: Date.now(), cut: cutBps, data };
  return data;
}

/** Preferred: the admin-managed catalog in the database (publicCatalog, already NET); falls back to the JSON file. */
export async function landingCatalogLive(cutBps: number): Promise<LandingCatalog> {
  try {
    const { publicCatalog } = await import('./public');
    const pc = await publicCatalog();
    const rows: Row[] = pc.verticals.flatMap((v) => v.companies.map((c) => ({ vertical: v.vertical || v.name, name: c.company, domain: c.domain, action: c.action, netCents: c.netCents, netPct: c.netPct })));
    if (rows.length) return assemble(rows);
  } catch { /* fall through */ }
  return landingCatalog(cutBps);
}

/** "Amex Blue Cash Preferred" -> "American Express"-style brand names for the logo wall. */
function brandName(n: string): string {
  const map: [RegExp, string][] = [[/^(american express|amex)/i, 'American Express'], [/^chase/i, 'Chase'], [/^citi/i, 'Citi'], [/^wells fargo/i, 'Wells Fargo'],
    [/^bofa/i, 'Bank of America'], [/^capital one/i, 'Capital One'], [/^td bank/i, 'TD Bank'], [/^apple/i, 'Apple'], [/^northwest/i, 'Northwest Registered Agent']];
  for (const [re, name] of map) if (re.test(n)) return name;
  return n;
}

// ---- Earnings estimate (network average earnings per click, net of the cut) ----
// Gross EPC ranges are AdsByMoney's published "Est. EPC Range" per campaign (research/adsbymoney.md).
export const EPC_CATEGORIES: { key: string; name: string; gross: [number, number]; example: string }[] = [
  { key: 'tax-relief', name: 'Tax relief', gross: [14, 18], example: 'Tax resolution firms' },
  { key: 'debt-relief', name: 'Debt relief', gross: [11, 14], example: 'Freedom, National Debt Relief' },
  { key: 'business-checking', name: 'Business banking', gross: [9, 12], example: 'Mercury, Found' },
  { key: 'business-insurance', name: 'Business insurance', gross: [8, 12], example: 'The Hartford, NEXT' },
  { key: 'gold-iras', name: 'Gold IRAs', gross: [6, 8], example: 'American Hartford Gold' },
  { key: 'business-registration', name: 'Business registration', gross: [4, 6], example: 'ZenBusiness, LegalZoom' },
  { key: 'savings', name: 'High-yield savings', gross: [3, 6], example: 'SoFi, CIT Bank' },
  { key: 'personal-loans', name: 'Personal loans', gross: [3, 6], example: 'Credible, Avant' },
];

export function netEpcRange(cutBps: number, gross: [number, number]): [number, number] {
  return [netFor(Math.round(gross[0] * 100), cutBps), netFor(Math.round(gross[1] * 100), cutBps)];
}
