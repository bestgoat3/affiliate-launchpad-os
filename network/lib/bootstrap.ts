import type { Q } from './db';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_TEMPLATES } from './email-templates';

// Karl's real tracking links and booking URL live outside git: config/private.json
// (or env: BOOKING_URL, OFFER_URL_<SLUG_UPPER>). See config/private.example.json.
function privateConfig(): { booking_url?: string; offer_urls?: Record<string, string> } {
  try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config', 'private.json'), 'utf8')); } catch { return {}; }
}
function offerUrl(slug: string): string {
  return process.env['OFFER_URL_' + slug.toUpperCase().replace(/-/g, '_')] ?? privateConfig().offer_urls?.[slug] ?? '';
}

interface Exec extends Q { exec(sql: string): Promise<void> }

export const DEFAULT_SETTINGS: Record<string, unknown> = {
  // Brand: Karl picks from research/naming.md. Change this one value and it updates everywhere.
  brand: { name: 'Merivant', domain: 'merivant.com', link_host: 'go.merivant.com', support_email: 'partners@merivant.com', pending_choice: true },
  default_cut_bps: 3000,
  cohort_cap: 10,
  booking_url: '',
  // Sub-ID mapping for AdsByMoney tracking links (confirmed from Karl's dashboard: 3 slots s1/s2/s3,
  // reported as S1/S2/S3). Placeholders: {click_id} {partner_id} {partner_slug} {offer_slug} {sub_slug}
  subid_template: 's1={click_id}&s2={partner_slug}&s3={sub_slug}',
  subid_confirmed: true,
  // AdsByMoney postbacks carry no status macro: new conversions land as this status until reconciled.
  postback_default_status: 'pending',
  tiers: [
    { name: 'Associate', min_net_cents: 0, perk: 'Full offer access and the creator kit' },
    { name: 'Partner', min_net_cents: 100000, perk: 'Priority support and early offer access' },
    { name: 'Senior Partner', min_net_cents: 500000, perk: 'Cut drops to 25% on your top offer' },
    { name: 'Elite', min_net_cents: 2500000, perk: '25% cut on every offer and a direct line to the team' },
    { name: 'Founders Circle', min_net_cents: 10000000, perk: 'Custom rates, co-marketing, and a seat on the product council' },
  ],
  scoring: {
    weights: { audience: 30, engagement: 20, niche_fit: 20, experience: 10, commitment: 10, completeness: 10 },
    banned_countries: [],
    banned_niches: ['gambling', 'adult', 'crypto signals'],
    fit_niches: ['personal finance', 'business', 'entrepreneur', 'credit', 'side hustle', 'real estate', 'budgeting', 'money', 'investing', 'small business'],
  },
  alerts: { slack_webhook_url: '', daily_digest: true },
  reconciliation_tolerance_cents: 0,
};

// Offers from Karl's AdsByMoney links (Drive: "All Affiliate Links").
// Only Business Registration's payout is confirmed ($700, from an AdsByMoney report). Others are estimates.
export const DEFAULT_OFFERS = [
  {
    slug: 'business-registration', name: 'Business Registration', vertical: 'Business', payout_type: 'CPA',
    gross: 70000, estimate: false, url: '', featured: true, sort: 1, cvr: 0.25,
    event: 'A new business registration is completed through the link.',
    points: ['Register a business the right way in one sitting', 'Good fit for side hustlers turning pro', 'Pairs well with a business checking account'],
    hooks: ['I registered my business in one afternoon. Here is the exact site I used.', 'Stop running your side hustle under your personal name.', 'If you made money this year from content, you need this before tax season.'],
    best: ['Short-form video', 'Lives', 'Email list', 'Stories'], banned: ['Incentivized traffic', 'Brand bidding'],
  },
  {
    slug: 'high-yield-savings', name: 'High-Yield Savings Account', vertical: 'Banking', payout_type: 'CPA',
    gross: 10000, estimate: true, url: '', featured: true, sort: 2, cvr: 0.06,
    event: 'A new account is opened (funding rules set by the bank).',
    points: ['Earn far more than a regular savings account', 'No change to daily banking', 'Takes about 10 minutes to open'],
    hooks: ['My bank paid me $3 in interest last year. This pays me over $1,000.', 'Your emergency fund should be earning money while you sleep.', 'The 10-minute money move I tell every friend about.'],
    best: ['Short-form video', 'Stories', 'Email list'], banned: ['Incentivized traffic', 'Cash-for-signup offers'],
  },
  {
    slug: 'business-checking', name: 'Business Checking Account', vertical: 'Banking', payout_type: 'CPA',
    gross: 20000, estimate: true, url: '', featured: true, sort: 3, cvr: 0.05,
    event: 'A new business checking account is opened.',
    points: ['Separate business and personal money', 'Builds a cleaner record for funding later', 'Opens online'],
    hooks: ['Mixing business and personal money is the #1 mistake new owners make.', 'The account I opened the day my LLC was approved.'],
    best: ['Short-form video', 'Long-form video', 'Email list'], banned: ['Incentivized traffic'],
  },
  {
    slug: 'debt-relief', name: 'Debt Relief', vertical: 'Debt', payout_type: 'CPL',
    gross: 25000, estimate: true, url: '', featured: true, sort: 4, cvr: 0.04,
    event: 'A qualified debt relief consultation lead is submitted.',
    points: ['Free consultation, no upfront fee', 'For people with $10K+ unsecured debt', 'See options before deciding'],
    hooks: ['If you have more than $10K in credit card debt, watch this before you pay another minimum.', 'There are options between paying forever and bankruptcy.'],
    best: ['Long-form video', 'Lives', 'Email list'], banned: ['Debt-free guarantees', 'Incentivized traffic'],
  },
  {
    slug: 'zenbusiness', name: 'ZenBusiness LLC Formation', vertical: 'Business', payout_type: 'CPA',
    gross: 10000, estimate: true, url: '', featured: true, sort: 5, cvr: 0.08,
    event: 'A paid LLC formation order is completed.',
    points: ['Form an LLC online in minutes', 'Registered agent and compliance options', 'Trusted by many small businesses'],
    hooks: ['How I formed my LLC from my phone.', 'An LLC is the first step to separating you from your business.'],
    best: ['Short-form video', 'Stories', 'Long-form video'], banned: ['Brand bidding', 'Incentivized traffic'],
  },
  {
    slug: 'personal-loan', name: 'Personal Loan', vertical: 'Lending', payout_type: 'CPL',
    gross: 12000, estimate: true, url: '', featured: false, sort: 6, cvr: 0.05,
    event: 'A qualified personal loan application is submitted.',
    points: ['Compare offers without hurting your score (soft check)', 'Use for consolidation or big expenses', 'Funds can arrive fast'],
    hooks: ['Paying 29% on a credit card? Compare a consolidation loan first.'],
    best: ['Long-form video', 'Email list'], banned: ['Guaranteed approval claims', 'Incentivized traffic'],
  },
  {
    slug: 'bad-credit-loan', name: 'Bad Credit Loan', vertical: 'Lending', payout_type: 'CPL',
    gross: 6000, estimate: true, url: '', featured: false, sort: 7, cvr: 0.06,
    event: 'A qualified loan application is submitted.',
    points: ['Options for fair or poor credit', 'Compare lenders in one place', 'Check rates first'],
    hooks: ['Bad credit does not mean no options. Compare before you borrow.'],
    best: ['Long-form video', 'Email list'], banned: ['Guaranteed approval claims', 'Incentivized traffic'],
  },
];

const STD_DISCLOSURE = 'I may earn a commission if you sign up through my link. Terms and eligibility apply; not financial advice.';

export async function ensureDefaults(d: Exec): Promise<void> {
  const defaults = { ...DEFAULT_SETTINGS, booking_url: process.env.BOOKING_URL ?? privateConfig().booking_url ?? '' };
  // Migrate the pre-research placeholder template to the confirmed AdsByMoney format.
  await d.query(`update settings set value=$1 where key='subid_template' and value = '"sub1={click_id}&sub2={partner_slug}&sub3={sub_slug}"'::jsonb`,
    [JSON.stringify(DEFAULT_SETTINGS.subid_template)]);
  for (const [key, value] of Object.entries(defaults)) {
    await d.query(`insert into settings(key, value) values ($1, $2) on conflict (key) do nothing`, [key, JSON.stringify(value)]);
  }
  for (const o of DEFAULT_OFFERS) {
    await d.query(
      `insert into offers (slug, name, vertical, payout_type, gross_payout_cents, payout_is_estimate, destination_url,
        conversion_event, key_points, hooks, best_traffic, banned_traffic, disclosure, est_cvr, featured, sort, rules)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) on conflict (slug) do nothing`,
      [o.slug, o.name, o.vertical, o.payout_type, o.gross, o.estimate, offerUrl(o.slug) || o.url, o.event, JSON.stringify(o.points),
        JSON.stringify(o.hooks), JSON.stringify(o.best), JSON.stringify(o.banned), STD_DISCLOSURE, o.cvr, o.featured, o.sort,
        'Disclose the partnership in every post (#ad or "paid partner"). No income or approval guarantees. No paying people to sign up.'],
    );
  }
  for (const [key, t] of Object.entries(DEFAULT_TEMPLATES)) {
    await d.query(`insert into email_templates(key, subject, body) values ($1,$2,$3) on conflict (key) do nothing`, [key, t.subject, t.body]);
  }
  // Owner account: created from env on first boot; password set via invite-style link printed to the console.
  const ownerEmail = process.env.OWNER_EMAIL;
  if (ownerEmail) {
    await d.query(`insert into users(email, name, role, email_verified_at) values (lower($1), 'Owner', 'owner', now()) on conflict (email) do nothing`, [ownerEmail]);
  }
}
