import { q } from './db';

/**
 * AdsByMoney per-campaign metrics for the owner's own (house) traffic, one row per report-timezone day and campaign.
 *
 * Why house rows only: a row whose S1 is one of our click ids or whose S2 is a creator slug came through a creator
 * link, so our own click tracking already counted that click and the ledger already holds its revenue. Storing it
 * here as well would count those clicks twice. Everything else (no creator) is traffic we never see, so this table
 * is the only place its clicks and conversions exist.
 *
 * AdsByMoney reports no conversion count, so est_conversions = round(earnings / the offer's fixed payout) when the
 * offer pays a fixed amount per sale or lead (CPA / CPL); 0 when the payout is unknown.
 */
export interface HouseRow { campaign?: string | null; content_unit?: string | null; clicks?: number | string | null; cents: number }

export interface OfferMatch { offerId: string; payoutCents: number }

const EMPTY = /^(|null|none|-|n\/a)$/i;
/** Lowercase, letters and digits only: "Business Registration Services" -> "businessregistrationservices". */
export const norm = (s: string | null | undefined) => String(s ?? '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
/** Words AdsByMoney adds to campaign names that our offer names do not carry. */
const NOISE = /(directlink|services|service|landingpage|lp|campaign|offer|top10|best)/g;
const loose = (s: string) => { const n = norm(s).replace(NOISE, ''); return n.endsWith('s') ? n.slice(0, -1) : n; };

type OfferRow = { id: string; slug: string; name: string; network_campaign: string | null; payout_type: string; gross_payout_cents: number; redirect_to_offer_id: string | null };
type CompanyRow = { offer_id: string; company: string; gross_payout_cents: number | null };

/** Builds a campaign-name -> offer matcher from the current catalog (one query each for offers and companies). */
export async function offerMatcher(): Promise<(campaign: string | null | undefined, contentUnit?: string | null) => OfferMatch | null> {
  const offers = await q<OfferRow>(`select id, slug, name, network_campaign, payout_type, gross_payout_cents, redirect_to_offer_id from offers`);
  const companies = await q<CompanyRow>(`select offer_id, company, gross_payout_cents from offer_companies`);
  const byId = new Map(offers.map((o) => [o.id, o]));
  // Retired offers (e.g. Business Registration) redirect to their replacement (ZenBusiness): follow the chain.
  const live = (id: string) => { let o = byId.get(id); for (let i = 0; o?.redirect_to_offer_id && i < 5; i++) o = byId.get(o.redirect_to_offer_id) ?? o; return o?.id ?? id; };
  const fixed = (o: OfferRow | undefined) => (o && /^(cpa|cpl)$/i.test(o.payout_type) && o.gross_payout_cents > 0 ? o.gross_payout_cents : 0);

  const unique = (ids: string[]) => { const s = new Set(ids.map(live)); return s.size === 1 ? [...s][0] : null; };
  const tiers: ((n: string, l: string) => string[])[] = [
    // 1. exact name / slug / AdsByMoney campaign name
    (n) => offers.filter((o) => n === norm(o.network_campaign) || n === norm(o.name) || n === norm(o.slug)).map((o) => o.id),
    // 2. same ignoring "Services", "Direct Link", plurals
    (_, l) => offers.filter((o) => l && (l === loose(o.network_campaign ?? '') || l === loose(o.name) || l === loose(o.slug))).map((o) => o.id),
    // 3. a company behind the offer, by name ("ZenBusiness Direct Link" -> ZenBusiness)
    (n, l) => companies.filter((c) => { const k = norm(c.company); return k.length >= 4 && (k === n || k === l || n.startsWith(k)); }).map((c) => c.offer_id),
  ];
  const cache = new Map<string, OfferMatch | null>();
  const one = (name: string): OfferMatch | null => {
    const n = norm(name), l = loose(name);
    if (!n) return null;
    if (cache.has(n)) return cache.get(n)!;
    let hit: OfferMatch | null = null;
    for (const t of tiers) {
      const id = unique(t(n, l));
      if (!id) continue;
      const o = byId.get(id);
      // A company with its own fixed payout is more precise than the offer's headline payout.
      const co = companies.find((c) => live(c.offer_id) === id && norm(c.company) && n.startsWith(norm(c.company)) && (c.gross_payout_cents ?? 0) > 0);
      hit = { offerId: id, payoutCents: co && fixed(o) ? Number(co.gross_payout_cents) : fixed(o) };
      break;
    }
    cache.set(n, hit);
    return hit;
  };
  return (campaign, contentUnit) => {
    for (const s of [campaign, contentUnit]) {
      const v = String(s ?? '').trim();
      if (!v || EMPTY.test(v)) continue;
      const m = one(v);
      if (m) return m;
    }
    return null;
  };
}

const intOf = (v: HouseRow['clicks']) => Number(String(v ?? 0).replace(/[^0-9]/g, '')) || 0;
/** Row key: the campaign name as AdsByMoney shows it (content unit when the campaign column is blank). */
export const campaignKey = (r: Pick<HouseRow, 'campaign' | 'content_unit'>) => {
  for (const s of [r.campaign, r.content_unit]) { const v = String(s ?? '').trim().replace(/\s+/g, ' '); if (v && !EMPTY.test(v)) return v.slice(0, 300); }
  return 'Unknown campaign';
};

/**
 * Replace `date`'s AdsByMoney rows with the given house rows, summed per campaign. Idempotent: posting the same
 * report again rewrites identical rows; a campaign that disappeared from the report is removed for that day.
 */
export async function upsertNetworkDaily(date: string, rows: HouseRow[]): Promise<{ campaigns: number; clicks: number; est_conversions: number; unmapped: string[] }> {
  const match = await offerMatcher();
  const agg = new Map<string, { clicks: number; cents: number; m: OfferMatch | null }>();
  for (const r of rows) {
    const k = campaignKey(r);
    const cur = agg.get(k) ?? { clicks: 0, cents: 0, m: match(r.campaign, r.content_unit) };
    cur.clicks += intOf(r.clicks); cur.cents += r.cents;
    agg.set(k, cur);
  }
  const keys = [...agg.keys()];
  await q(`delete from network_daily where day=$1::date and source='abm' and not (campaign = any($2::text[]))`, [date, keys]);
  let clicks = 0, est = 0;
  const unmapped: string[] = [];
  for (const [k, a] of agg) {
    const e = a.m && a.m.payoutCents > 0 && a.cents > 0 ? Math.round(a.cents / a.m.payoutCents) : 0;
    clicks += a.clicks; est += e;
    if (!a.m) unmapped.push(k);
    await q(`insert into network_daily(day, campaign, offer_id, clicks, earnings_cents, est_conversions, source, updated_at)
      values ($1::date,$2,$3,$4,$5,$6,'abm',now())
      on conflict (day, campaign) do update set offer_id=excluded.offer_id, clicks=excluded.clicks, earnings_cents=excluded.earnings_cents,
        est_conversions=excluded.est_conversions, source=excluded.source, updated_at=now()`,
      [date, k, a.m?.offerId ?? null, a.clicks, a.cents, e]);
  }
  return { campaigns: keys.length, clicks, est_conversions: est, unmapped };
}
