import { z } from 'zod';
import { parseDollars } from './money';
import type { Tier } from './settings';

/**
 * Parsing for the admin Settings form's Tiers and Application scoring controls.
 * The form uses plain inputs (dollars, numbers, comma lists); what gets stored keeps the
 * exact shapes the rest of the app reads: tiers = Tier[] (min_net_cents) and
 * scoring = { weights, fit_niches, banned_niches, banned_countries }.
 */

export const WEIGHT_KEYS = ['audience', 'engagement', 'niche_fit', 'experience', 'commitment', 'completeness'] as const;
export type WeightKey = (typeof WEIGHT_KEYS)[number];
export type Scoring = { weights: Record<WeightKey, number>; fit_niches: string[]; banned_niches: string[]; banned_countries: string[] };

export type ParseResult<T> = { ok: true; value: T } | { ok: false; message: string };

const MAX_TIERS = 20;
const MAX_TAGS = 100;

const TierSchema = z.object({
  name: z.string().trim().min(1, 'Every tier needs a name.').max(60, 'Tier names must be 60 characters or fewer.'),
  perk: z.string().trim().max(200, 'Tier perks must be 200 characters or fewer.'),
  min_net_cents: z.number().int().min(0, 'Earnings needed cannot be negative.').max(100_000_000_00, 'Earnings needed is too large.'),
});

const TiersSchema = z.array(TierSchema)
  .min(1, 'Keep at least one tier.')
  .max(MAX_TIERS, `At most ${MAX_TIERS} tiers.`)
  .superRefine((tiers, ctx) => {
    const names = tiers.map((t) => t.name.toLowerCase());
    if (new Set(names).size !== names.length) ctx.addIssue({ code: 'custom', message: 'Two tiers have the same name. Each tier needs its own name.' });
    const amounts = tiers.map((t) => t.min_net_cents);
    if (new Set(amounts).size !== amounts.length) ctx.addIssue({ code: 'custom', message: 'Two tiers need the same earnings. Give each tier a different amount.' });
    if (!amounts.includes(0)) ctx.addIssue({ code: 'custom', message: 'The first tier must start at $0 so every new creator has a tier.' });
  });

const TagSchema = z.array(z.string().trim().min(1).max(60, 'Each tag must be 60 characters or fewer.')).max(MAX_TAGS, `At most ${MAX_TAGS} tags per list.`);

const ScoringSchema = z.object({
  weights: z.object(Object.fromEntries(WEIGHT_KEYS.map((k) => [k, z.number().int('Weights must be whole numbers.').min(0, 'Weights cannot be negative.').max(100, 'A weight cannot be more than 100.')])) as Record<WeightKey, z.ZodNumber>),
  fit_niches: TagSchema,
  banned_niches: TagSchema,
  banned_countries: TagSchema,
}).superRefine((s, ctx) => {
  const total = WEIGHT_KEYS.reduce((t, k) => t + s.weights[k], 0);
  if (total !== 100) ctx.addIssue({ code: 'custom', message: `The scoring weights add up to ${total}. They must add up to exactly 100.` });
});

const str = (v: FormDataEntryValue | null | undefined) => (typeof v === 'string' ? v : '');

/** "a, b,  B ,c" -> ['a','b','c'] (trimmed, lower-cased, de-duplicated, empty dropped). */
export function splitTags(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(/[,\n]/)) {
    const t = part.trim().replace(/\s+/g, ' ').toLowerCase();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/** Cents -> plain dollars text for an input ("1000", "12.50"). */
export function centsToDollarsInput(cents: number): string {
  const n = Math.max(0, Math.round(Number(cents) || 0));
  return n % 100 === 0 ? String(n / 100) : (n / 100).toFixed(2);
}

/** Reads tier_name / tier_perk / tier_dollars (one entry per row). Blank rows are ignored. Sorted by threshold. */
export function parseTiersForm(fd: FormData): ParseResult<Tier[]> {
  const names = fd.getAll('tier_name').map(str);
  const perks = fd.getAll('tier_perk').map(str);
  const dollars = fd.getAll('tier_dollars').map(str);
  const rows = Math.max(names.length, perks.length, dollars.length);
  if (rows > MAX_TIERS * 2) return { ok: false, message: `At most ${MAX_TIERS} tiers.` };
  const tiers: Tier[] = [];
  for (let i = 0; i < rows; i++) {
    const name = (names[i] ?? '').trim();
    const perk = (perks[i] ?? '').trim();
    const amount = (dollars[i] ?? '').trim();
    if (!name && !perk && !amount) continue; // an empty row someone added and left blank
    let cents: number;
    try { cents = amount === '' ? NaN : parseDollars(amount); } catch { cents = NaN; }
    if (!Number.isFinite(cents)) return { ok: false, message: `Tier "${name || `row ${i + 1}`}": enter the lifetime earnings needed in dollars, like 1000 or 1,000.00.` };
    tiers.push({ name, perk, min_net_cents: cents });
  }
  const r = TiersSchema.safeParse(tiers);
  if (!r.success) return { ok: false, message: r.error.issues[0]?.message ?? 'Check the tiers.' };
  return { ok: true, value: [...r.data].sort((a, b) => a.min_net_cents - b.min_net_cents) };
}

/** Reads score_w_<key> numbers and score_fit_niches / score_banned_niches / score_banned_countries comma lists. */
export function parseScoringForm(fd: FormData, existing: Record<string, unknown> = {}): ParseResult<Scoring & Record<string, unknown>> {
  const weights: Record<string, number> = {};
  for (const k of WEIGHT_KEYS) {
    const raw = str(fd.get(`score_w_${k}`)).trim();
    const n = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(n)) return { ok: false, message: `The "${k.replace('_', ' ')}" weight must be a number.` };
    weights[k] = n;
  }
  const candidate = {
    weights,
    fit_niches: splitTags(str(fd.get('score_fit_niches'))),
    banned_niches: splitTags(str(fd.get('score_banned_niches'))),
    banned_countries: splitTags(str(fd.get('score_banned_countries'))),
  };
  const r = ScoringSchema.safeParse(candidate);
  if (!r.success) return { ok: false, message: r.error.issues[0]?.message ?? 'Check the scoring settings.' };
  // Keep any other keys already stored on the scoring setting untouched.
  return { ok: true, value: { ...existing, ...(r.data as Scoring) } };
}
