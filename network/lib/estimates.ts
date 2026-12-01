// Estimated earnings shown to approved creators in the marketplace. Pure functions; everything here is NET
// (after the creator's cut) and is always labelled as an estimate in the UI.
import { fmt } from './money';

export interface CompanyRow {
  company: string; domain: string; action: string;
  net_payout_cents: number | null; net_revshare_pct: number | string | null;
}
export interface CompanyEstimate {
  company: string; domain: string; actions: string[];
  kind: 'fixed' | 'tiered' | 'revshare' | 'mixed' | 'none';
  lowCents: number; highCents: number;     // per approval (typical range for revshare)
  revsharePct: number | null;              // net % for revshare companies
  label: string;                           // "Est. $441–$490 per approval"
  bestCents: number;                       // for sorting
}

/** Fixed payouts can be adjusted down occasionally (partial approvals, clawbacks): show 90–100% of net. */
export const FIXED_LOW_FACTOR = 0.9;
/** Revshare under this % is a share of the funded LOAN amount; at or above it, a share of the network's lead revenue. */
const LOAN_AMOUNT_PCT_THRESHOLD = 5;
const TYPICAL_LOAN_CENTS: [number, number] = [500000, 1500000];   // $5K–$15K funded loan
const TYPICAL_LEAD_REVENUE_CENTS: [number, number] = [2000, 6000]; // $20–$60 network revenue per lead

const money = (c: number) => fmt(c);

export function revshareRange(netPct: number): [number, number] {
  const base = netPct < LOAN_AMOUNT_PCT_THRESHOLD ? TYPICAL_LOAN_CENTS : TYPICAL_LEAD_REVENUE_CENTS;
  return [Math.round((base[0] * netPct) / 100), Math.round((base[1] * netPct) / 100)];
}

/** Group a vertical's company rows (a company can have several actions/tiers) into one estimate per company. */
export function estimateCompanies(rows: CompanyRow[]): CompanyEstimate[] {
  const groups = new Map<string, CompanyRow[]>();
  for (const r of rows) groups.set(r.company, [...(groups.get(r.company) ?? []), r]);
  const out: CompanyEstimate[] = [];
  for (const [company, rs] of groups) {
    const fixed = rs.map((r) => r.net_payout_cents).filter((n): n is number => n != null && n > 0);
    const pcts = rs.map((r) => (r.net_revshare_pct == null ? null : Number(r.net_revshare_pct))).filter((n): n is number => n != null && n > 0);
    let kind: CompanyEstimate['kind'] = 'none';
    let low = 0, high = 0, label = 'Payout set per approval';
    const pct = pcts.length ? Math.max(...pcts) : null;
    if (fixed.length === 1 && !pcts.length) {
      kind = 'fixed'; high = fixed[0]; low = Math.round(high * FIXED_LOW_FACTOR);
      label = low === high ? `Est. ${money(high)} per approval` : `Est. ${money(low)}–${money(high)} per approval`;
    } else if (fixed.length > 1 && !pcts.length) {
      kind = 'tiered'; low = Math.min(...fixed); high = Math.max(...fixed);
      label = `Est. ${money(low)}–${money(high)} per approval (tiered)`;
    } else if (pcts.length && !fixed.length) {
      kind = 'revshare'; [low, high] = revshareRange(pct!);
      label = `Est. ${pct}% of revenue (~${money(low)}–${money(high)} typical)`;
    } else if (pcts.length && fixed.length) {
      kind = 'mixed'; const [rl, rh] = revshareRange(pct!);
      low = Math.min(rl, ...fixed); high = Math.max(rh, ...fixed);
      label = `Est. ${money(low)}–${money(high)} per approval, or ${pct}% of revenue`;
    }
    out.push({ company, domain: rs[0].domain, actions: [...new Set(rs.map((r) => r.action))], kind, lowCents: low, highCents: high, revsharePct: pct, label, bestCents: high });
  }
  return out.sort((a, b) => b.bestCents - a.bestCents || a.company.localeCompare(b.company));
}

/**
 * Estimated net earnings per 1,000 clicks for a vertical.
 * Prefers the network's own EPC range (real traffic data). Otherwise conversion rate (capped at 3%) x typical payout.
 */
export function per1kClicks(opts: { netEpcLowCents?: number | null; netEpcHighCents?: number | null; estCvr?: number | string | null; estimates: CompanyEstimate[] }): { lowCents: number; highCents: number; basis: string } | null {
  if (opts.netEpcLowCents != null && opts.netEpcHighCents != null && opts.netEpcHighCents > 0) {
    return { lowCents: opts.netEpcLowCents * 1000, highCents: opts.netEpcHighCents * 1000, basis: "based on the network's earnings per click for this offer" };
  }
  const paid = opts.estimates.filter((e) => e.highCents > 0);
  if (!paid.length) return null;
  const cvr = Math.min(Math.max(Number(opts.estCvr ?? 0.03), 0.001), 0.03);
  const mids = paid.map((e) => (e.lowCents + e.highCents) / 2).sort((a, b) => a - b);
  const median = mids[Math.floor(mids.length / 2)];
  const lowest = mids[0];
  return { lowCents: Math.round(1000 * cvr * 0.5 * lowest), highCents: Math.round(1000 * cvr * median), basis: `at a ${(cvr * 100).toFixed(1)}% conversion rate` };
}
