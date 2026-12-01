// Earnings simulator math (pure, no I/O). The landing page owns the visuals and imports this.
// Realism: creator traffic splits between low-ticket offers (apps, surveys, savings, loans: easy yes, small payout)
// and high-ticket offers (business registration, funding, gold IRAs, premium cards: harder yes, big payout).
// High-ticket offers convert at a fraction of the low-ticket rate, so a blended estimate stays credible.

export interface SimTier { netCents: number; label: string }
export interface SimTiers { low: SimTier; high: SimTier }
export interface SimInput {
  clicks: number;            // link clicks per month
  cvrPct: number;            // conversion rate on low-ticket offers, in percent (e.g. 3 = 3%)
  highTicketShare: number;   // 0..1 share of clicks sent to high-ticket offers
}
export interface SimResult {
  monthlyCents: number;
  yearlyCents: number;
  lowConversions: number;
  highConversions: number;
  blendedEpcCents: number;   // net earnings per click
  assumptions: string[];
}

/** High-ticket offers convert at this fraction of the low-ticket conversion rate. */
export const HIGH_TICKET_CVR_FACTOR = 0.25;
/** Net payout at or above this is "high-ticket". */
export const HIGH_TICKET_THRESHOLD_CENTS = 10000;

export const SIM_DEFAULTS: SimInput = { clicks: 1500, cvrPct: 3, highTicketShare: 0.3 };
export const SIM_LIMITS = { clicks: { min: 100, max: 50000, step: 100 }, cvrPct: { min: 0.5, max: 8, step: 0.5 }, highTicketShare: { min: 0, max: 1, step: 0.05 } };

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/** Typical (median) net payout for each tier from catalog net payouts. Falls back to conservative constants. */
export function tiersFromNetPayouts(netCents: number[]): SimTiers {
  const paid = netCents.filter((n) => n > 0);
  const low = paid.filter((n) => n < HIGH_TICKET_THRESHOLD_CENTS);
  const high = paid.filter((n) => n >= HIGH_TICKET_THRESHOLD_CENTS);
  return {
    low: { netCents: median(low) || 2500, label: 'Everyday offers (apps, surveys, savings, loans)' },
    high: { netCents: median(high) || 15000, label: 'High-ticket offers (business, funding, gold IRAs, premium cards)' },
  };
}

export function simulate(input: SimInput, tiers: SimTiers): SimResult {
  const clicks = Math.max(0, Math.round(input.clicks));
  const share = Math.min(1, Math.max(0, input.highTicketShare));
  const cvr = Math.max(0, input.cvrPct) / 100;
  const lowConversions = clicks * (1 - share) * cvr;
  const highConversions = clicks * share * cvr * HIGH_TICKET_CVR_FACTOR;
  const monthlyCents = Math.round(lowConversions * tiers.low.netCents + highConversions * tiers.high.netCents);
  return {
    monthlyCents,
    yearlyCents: monthlyCents * 12,
    lowConversions: Math.round(lowConversions * 10) / 10,
    highConversions: Math.round(highConversions * 10) / 10,
    blendedEpcCents: clicks ? Math.round(monthlyCents / clicks) : 0,
    assumptions: [
      `${Math.round((1 - share) * 100)}% of clicks go to everyday offers that pay about $${(tiers.low.netCents / 100).toFixed(0)} each and convert at ${input.cvrPct}%.`,
      `${Math.round(share * 100)}% go to high-ticket offers that pay about $${(tiers.high.netCents / 100).toFixed(0)} each and convert at ${(input.cvrPct * HIGH_TICKET_CVR_FACTOR).toFixed(2)}%.`,
      'Payouts are your share after our cut. Results vary; this is an estimate, not a promise.',
    ],
  };
}
