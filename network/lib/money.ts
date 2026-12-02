// All money is integer cents. All rates are basis points (bps): 3000 = 30%.
// Rounding rule: the platform amount is rounded half-up to the nearest cent; the partner
// receives the exact remainder, so platform + partner always equals gross with no lost cents.

export const DEFAULT_CUT_BPS = 3000;
export const CUT_OPTIONS_BPS = [1000, 2500, 3000] as const;

export function assertCents(n: number, label = 'amount'): void {
  if (!Number.isInteger(n)) throw new Error(`${label} must be integer cents, got ${n}`);
}

export function assertBps(bps: number): void {
  if (!Number.isInteger(bps) || bps < 0 || bps > 10000) throw new Error(`cut must be 0..10000 bps, got ${bps}`);
}

/** Round half away from zero, integer-only (no float drift). */
function roundDiv(numer: number, denom: number): number {
  const sign = numer < 0 ? -1 : 1;
  const a = Math.abs(numer);
  return sign * Math.floor((a * 2 + denom) / (denom * 2));
}

export interface Split { gross_cents: number; cut_bps: number; platform_cents: number; net_cents: number }

export function split(grossCents: number, cutBps: number): Split {
  assertCents(grossCents, 'gross');
  assertBps(cutBps);
  const platform = roundDiv(grossCents * cutBps, 10000);
  return { gross_cents: grossCents, cut_bps: cutBps, platform_cents: platform, net_cents: grossCents - platform };
}

/** Net payout a partner sees for an offer (e.g. $160 at 30% -> $112). */
export function netFor(grossCents: number, cutBps: number): number {
  return split(grossCents, cutBps).net_cents;
}

/** Cut resolution order: per-partner-per-offer override, then per-partner rate, then default. */
export function resolveCut(opts: { offerOverrideBps?: number | null; partnerBps?: number | null; defaultBps?: number }): number {
  const v = opts.offerOverrideBps ?? opts.partnerBps ?? opts.defaultBps ?? DEFAULT_CUT_BPS;
  assertBps(v);
  return v;
}

/** The clawback row for a reversal: exact negative of the original split. */
export function reversalOf(s: Split): Split {
  return { gross_cents: -s.gross_cents, cut_bps: s.cut_bps, platform_cents: -s.platform_cents, net_cents: -s.net_cents };
}

export function fmt(cents: number, opts: { cents?: boolean } = {}): string {
  const showCents = opts.cents ?? cents % 100 !== 0;
  return (cents < 0 ? '-' : '') + '$' + (Math.abs(cents) / 100).toLocaleString('en-US', {
    minimumFractionDigits: showCents ? 2 : 0, maximumFractionDigits: showCents ? 2 : 0,
  });
}

/** Parse "$1,234.56" / "1234.56" / "700" into integer cents without float error. */
export function parseDollars(s: string | number): number {
  const str = String(s).replace(/[$,\s]/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(str)) throw new Error(`not a dollar amount: ${s}`);
  const neg = str.startsWith('-');
  const [whole, frac = ''] = str.replace('-', '').split('.');
  const cents = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  return neg ? -cents : cents;
}
