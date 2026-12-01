import { describe, it, expect } from 'vitest';
import { parseTiersForm, parseScoringForm, splitTags, centsToDollarsInput, WEIGHT_KEYS } from '../lib/settings-form';
import { DEFAULT_SETTINGS } from '../lib/bootstrap';

const form = (entries: [string, string][]) => { const fd = new FormData(); for (const [k, v] of entries) fd.append(k, v); return fd; };
const tierRows = (rows: [string, string, string][]) => form([['tiers_present', '1'], ...rows.flatMap(([n, p, d]) => [['tier_name', n], ['tier_perk', p], ['tier_dollars', d]] as [string, string][])]);
const scoringForm = (w: Partial<Record<string, string>>, tags: Partial<Record<string, string>> = {}) => form([
  ['scoring_present', '1'],
  ...WEIGHT_KEYS.map((k) => [`score_w_${k}`, w[k] ?? '0'] as [string, string]),
  ['score_fit_niches', tags.fit ?? ''], ['score_banned_niches', tags.niches ?? ''], ['score_banned_countries', tags.countries ?? ''],
]);

describe('settings form: tiers', () => {
  it('converts dollars to min_net_cents and sorts by threshold', () => {
    const r = parseTiersForm(tierRows([['Elite', 'Big perk', '25,000'], ['Associate', 'Kit', '0'], ['Partner', 'Support', '$1,000.50']]));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toEqual([
      { name: 'Associate', perk: 'Kit', min_net_cents: 0 },
      { name: 'Partner', perk: 'Support', min_net_cents: 100050 },
      { name: 'Elite', perk: 'Big perk', min_net_cents: 2500000 },
    ]);
  });

  it('round-trips the default tiers through the dollar inputs unchanged', () => {
    const defaults = DEFAULT_SETTINGS.tiers as { name: string; perk: string; min_net_cents: number }[];
    const r = parseTiersForm(tierRows(defaults.map((t) => [t.name, t.perk, centsToDollarsInput(t.min_net_cents)])));
    expect(r.ok && r.value).toEqual(defaults);
  });

  it('ignores fully blank rows', () => {
    const r = parseTiersForm(tierRows([['Associate', 'Kit', '0'], ['', '', '']]));
    expect(r.ok && r.value.length).toBe(1);
  });

  it.each([
    [[['Associate', 'Kit', '0'], ['Partner', 'x', 'abc']], /dollars/],
    [[['Associate', 'Kit', '0'], ['Partner', 'x', '-5']], /dollars|negative/],
    [[['Associate', 'Kit', '0'], ['', 'x', '100']], /name/],
    [[['Associate', 'Kit', '0'], ['associate', 'x', '100']], /same name/],
    [[['Associate', 'Kit', '0'], ['Partner', 'x', '0']], /same earnings/],
    [[['Partner', 'x', '100']], /\$0/],
    [[], /at least one/],
  ] as [[string, string, string][], RegExp][])('rejects bad tiers %#', (rows, msg) => {
    const r = parseTiersForm(tierRows(rows));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(msg);
  });
});

describe('settings form: scoring', () => {
  const good = { audience: '30', engagement: '20', niche_fit: '20', experience: '10', commitment: '10', completeness: '10' };

  it('parses weights and tag lists into the stored shape', () => {
    const r = parseScoringForm(scoringForm(good, { fit: 'Personal Finance, credit,  credit , side   hustle', niches: 'gambling', countries: 'Canada' }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toEqual({
      weights: { audience: 30, engagement: 20, niche_fit: 20, experience: 10, commitment: 10, completeness: 10 },
      fit_niches: ['personal finance', 'credit', 'side hustle'],
      banned_niches: ['gambling'],
      banned_countries: ['canada'],
    });
  });

  it('keeps unknown keys already stored on the scoring setting', () => {
    const r = parseScoringForm(scoringForm(good), { extra_flag: true, weights: { audience: 1 } });
    expect(r.ok && r.value.extra_flag).toBe(true);
    expect(r.ok && r.value.weights.audience).toBe(30);
  });

  it('round-trips the default scoring', () => {
    const d = DEFAULT_SETTINGS.scoring as any;
    const r = parseScoringForm(scoringForm(Object.fromEntries(Object.entries(d.weights).map(([k, v]) => [k, String(v)])), { fit: d.fit_niches.join(', '), niches: d.banned_niches.join(', '), countries: d.banned_countries.join(', ') }));
    expect(r.ok && r.value).toEqual(d);
  });

  it('requires the weights to total exactly 100', () => {
    const r = parseScoringForm(scoringForm({ ...good, audience: '31' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/101.*exactly 100/);
  });

  it.each([['-10'], ['12.5'], ['abc'], ['150']])('rejects a bad weight %s', (v) => {
    const r = parseScoringForm(scoringForm({ ...good, audience: v }));
    expect(r.ok).toBe(false);
  });
});

describe('settings form: helpers', () => {
  it('splitTags trims, lower-cases and de-duplicates', () => {
    expect(splitTags(' A, b ,,a\nC ')).toEqual(['a', 'b', 'c']);
  });
  it('centsToDollarsInput formats whole and fractional amounts', () => {
    expect(centsToDollarsInput(0)).toBe('0');
    expect(centsToDollarsInput(100000)).toBe('1000');
    expect(centsToDollarsInput(100050)).toBe('1000.50');
  });
});
