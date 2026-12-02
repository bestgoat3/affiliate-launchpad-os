import { DEFAULT_BOOKING } from './booking/slots';
import type { Q } from './db';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_TEMPLATES, LEGACY_PASSWORD_RESET_BODY } from './email-templates';

// The owner's real tracking links and booking URL live outside git: config/private.json
// (or env: BOOKING_URL, OFFER_URL_<SLUG_UPPER>). See config/private.example.json.
function privateConfig(): { booking_url?: string; offer_urls?: Record<string, string>; owner_name_tokens?: string[] } {
  try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config', 'private.json'), 'utf8')); } catch { return {}; }
}
function offerUrl(slug: string): string {
  return process.env['OFFER_URL_' + slug.toUpperCase().replace(/-/g, '_')] ?? privateConfig().offer_urls?.[slug] ?? '';
}

interface Exec extends Q { exec(sql: string): Promise<void> }

export const DEFAULT_SETTINGS: Record<string, unknown> = {
  // Brand: the owner picks from research/naming.md. Change this one value and it updates everywhere.
  brand: { name: 'Noblevant', domain: 'noblevant.com', link_host: 'go.noblevant.com', support_email: 'partners@noblevant.com', pending_choice: false },
  // Public operator identity. The owner is never named publicly; the owner supplies the real LLC later.
  legal_entity: 'Noblevant Partners', // shown as operator on legal pages; replace with the LLC name
  legal_address: '',
  // Words that must never appear in a destination URL (e.g. the owner's name in AdsByMoney /lp/ pages).
  // Real values live in gitignored config/private.json ("owner_name_tokens").
  owner_name_tokens: [],
  default_cut_bps: 3000,
  // Revenue posts the day after it happens (clicks stay live), matched to AdsByMoney's daily report.
  revenue_posting: 'next_day',
  report_timezone: 'America/Los_Angeles',
  cohort_cap: 10,
  booking_url: '',
  // On-site booking (lib/booking). Owner calendar email + busy ICS URL come from env/private config when empty here.
  booking: DEFAULT_BOOKING,
  // Sub-ID mapping for AdsByMoney tracking links (confirmed from the owner's dashboard: 3 slots s1/s2/s3,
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

// Offers from the owner's AdsByMoney links.
// Only Business Registration's payout is confirmed ($700, from an AdsByMoney report). Others are estimates.
export const DEFAULT_OFFERS = [
  {
    slug: 'business-registration', campaign: 'Business Registration Services', epc: [400, 600], name: 'Business Registration', vertical: 'Business', payout_type: 'CPA',
    gross: 70000, estimate: false, url: '', featured: true, sort: 1, cvr: 0.25,
    event: 'A new business registration is completed through the link.',
    points: ['Register a business the right way in one sitting', 'Good fit for side hustlers turning pro', 'Pairs well with a business checking account'],
    hooks: ['I registered my business in one afternoon. Here is the exact site I used.', 'Stop running your side hustle under your personal name.', 'If you made money this year from content, you need this before tax season.'],
    best: ['Short-form video', 'Lives', 'Email list', 'Stories'], banned: ['Incentivized traffic', 'Brand bidding'],
  },
  {
    slug: 'high-yield-savings', campaign: 'High-Yield Savings Accounts', epc: [300, 600], name: 'High-Yield Savings Account', vertical: 'Banking', payout_type: 'CPA',
    gross: 10000, estimate: true, url: '', featured: true, sort: 2, cvr: 0.06,
    event: 'A new account is opened (funding rules set by the bank).',
    points: ['Earn far more than a regular savings account', 'No change to daily banking', 'Takes about 10 minutes to open'],
    hooks: ['My bank paid me $3 in interest last year. This pays me over $1,000.', 'Your emergency fund should be earning money while you sleep.', 'The 10-minute money move I tell every friend about.'],
    best: ['Short-form video', 'Stories', 'Email list'], banned: ['Incentivized traffic', 'Cash-for-signup offers'],
  },
  {
    slug: 'business-checking', campaign: 'Business Checking Accounts', epc: [900, 1200], name: 'Business Checking Account', vertical: 'Banking', payout_type: 'CPA',
    gross: 20000, estimate: true, url: '', featured: true, sort: 3, cvr: 0.05,
    event: 'A new business checking account is opened.',
    points: ['Separate business and personal money', 'Builds a cleaner record for funding later', 'Opens online'],
    hooks: ['Mixing business and personal money is the #1 mistake new owners make.', 'The account I opened the day my LLC was approved.'],
    best: ['Short-form video', 'Long-form video', 'Email list'], banned: ['Incentivized traffic'],
  },
  {
    slug: 'debt-relief', campaign: 'Debt Relief', epc: [1100, 1400], name: 'Debt Relief', vertical: 'Debt', payout_type: 'CPL',
    gross: 25000, estimate: true, url: '', featured: true, sort: 4, cvr: 0.04,
    event: 'A qualified debt relief consultation lead is submitted.',
    points: ['Free consultation, no upfront fee', 'For people with $10K+ unsecured debt', 'See options before deciding'],
    hooks: ['If you have more than $10K in credit card debt, watch this before you pay another minimum.', 'There are options between paying forever and bankruptcy.'],
    best: ['Long-form video', 'Lives', 'Email list'], banned: ['Debt-free guarantees', 'Incentivized traffic'],
  },
  {
    slug: 'zenbusiness', campaign: 'Business Registration Services', epc: [400, 600], name: 'ZenBusiness LLC Formation', vertical: 'Business', payout_type: 'CPA',
    gross: 10000, estimate: true, url: '', featured: true, sort: 5, cvr: 0.08,
    event: 'A paid LLC formation order is completed.',
    points: ['Form an LLC online in minutes', 'Registered agent and compliance options', 'Trusted by many small businesses'],
    hooks: ['How I formed my LLC from my phone.', 'An LLC is the first step to separating you from your business.'],
    best: ['Short-form video', 'Stories', 'Long-form video'], banned: ['Brand bidding', 'Incentivized traffic'],
  },
  {
    slug: 'personal-loan', campaign: 'Personal Loans', epc: [300, 600], name: 'Personal Loan', vertical: 'Lending', payout_type: 'CPL',
    gross: 12000, estimate: true, url: '', featured: false, sort: 6, cvr: 0.05,
    event: 'A qualified personal loan application is submitted.',
    points: ['Compare offers without hurting your score (soft check)', 'Use for consolidation or big expenses', 'Funds can arrive fast'],
    hooks: ['Paying 29% on a credit card? Compare a consolidation loan first.'],
    best: ['Long-form video', 'Email list'], banned: ['Guaranteed approval claims', 'Incentivized traffic'],
  },
  {
    slug: 'bad-credit-loan', campaign: 'Bad Credit Loans', epc: [200, 400], name: 'Bad Credit Loan', vertical: 'Lending', payout_type: 'CPL',
    gross: 6000, estimate: true, url: '', featured: false, sort: 7, cvr: 0.06,
    event: 'A qualified loan application is submitted.',
    points: ['Options for fair or poor credit', 'Compare lenders in one place', 'Check rates first'],
    hooks: ['Bad credit does not mean no options. Compare before you borrow.'],
    best: ['Long-form video', 'Email list'], banned: ['Guaranteed approval claims', 'Incentivized traffic'],
  },
];


// Remaining AdsByMoney campaigns (research/adsbymoney.md). Payouts are placeholders marked as estimates;
// these stay hidden until the owner pastes the campaign's tracking link in Admin -> Offers.
type Extra = [slug: string, name: string, campaign: string, vertical: string, type: string, grossEst: number, epcLo: number | null, epcHi: number | null, featured: boolean, event: string];
const EXTRA: Extra[] = [
  ['tax-relief', 'Tax Relief', 'Tax Relief', 'Debt', 'CPL', 30000, 1400, 1800, true, 'A qualified tax relief consultation lead.'],
  ['gold-ira', 'Gold IRA', 'Gold IRAs', 'Investing', 'CPL', 20000, 600, 800, true, 'A qualified Gold IRA information request.'],
  ['student-loans', 'Student Loan Refinancing', 'Student Loans', 'Lending', 'CPL', 15000, 1000, 1200, false, 'A qualified student loan application.'],
  ['business-insurance', 'Business Insurance', 'Business Insurance', 'Insurance', 'CPL', 8000, 800, 1200, false, 'A business insurance quote request.'],
  ['homeowners-insurance', 'Homeowners Insurance', 'Homeowners Insurance', 'Insurance', 'CPL', 6000, 800, 1200, false, 'A homeowners insurance quote request.'],
  ['life-insurance', 'Life Insurance', 'Life Insurance', 'Insurance', 'CPL', 8000, 800, 1200, false, 'A life insurance quote request.'],
  ['pet-insurance', 'Pet Insurance', 'Pet Insurance', 'Insurance', 'CPA', 5000, 800, 1200, false, 'A pet insurance policy or quote.'],
  ['heloc', 'HELOC', 'HELOC', 'Lending', 'CPL', 12000, 800, 1200, false, 'A qualified home equity line of credit application.'],
  ['ira', 'IRA', 'IRAs', 'Investing', 'CPA', 10000, 600, 700, false, 'A new IRA account opened.'],
  ['stock-brokers', 'Online Stock Brokers', 'Online Stock Brokers', 'Investing', 'CPA', 10000, 500, 800, false, 'A new brokerage account opened.'],
  ['mortgage-purchase', 'Mortgage Purchase', 'Mortgage Purchase', 'Lending', 'CPL', 10000, 500, 800, false, 'A qualified mortgage purchase lead.'],
  ['travel-insurance', 'Travel Insurance', 'Travel Insurance', 'Insurance', 'CPA', 3000, 300, 600, false, 'A travel insurance policy purchased.'],
  ['checking-accounts', 'Checking Accounts', 'Checking Accounts', 'Banking', 'CPA', 7500, 200, 400, false, 'A new checking account opened.'],
  ['id-theft', 'ID Theft Protection', 'ID Theft', 'Protection', 'CPA', 3000, 200, 300, false, 'A new identity theft protection signup.'],
  ['will-software', 'Last Will & Testament Software', 'Last Will & Testament Software', 'Legal', 'CPA', 3000, 200, 300, false, 'A will purchased online.'],
  ['cds', 'CDs', 'CDs', 'Banking', 'CPA', 5000, 100, 200, false, 'A new CD account opened.'],
  ['car-insurance', 'Car Insurance', 'Car Insurance', 'Insurance', 'CPL', 1500, 50, 2000, false, 'A car insurance quote request.'],
  ['budgeting-apps', 'Budgeting Apps', 'Budgeting Apps', 'Banking', 'CPA', 2000, null, null, false, 'A budgeting app signup.'],
  ['payroll-software', 'Payroll Software (ADP)', 'Payroll Software', 'Business', 'CPL', 10000, null, null, false, 'A qualified payroll software demo request.'],
];

// Verticals that exist only in Karl's payout sheets (not yet approved for on the network: network_status 'request') (config/catalog.json), not yet as ABM campaigns we seeded.
const SHEET_OFFERS: Record<string, { name: string; vertical: string; payout_type: string; event: string; points: string[] }> = {
  'make-money': { name: 'Make Money Apps', vertical: 'Side Income', payout_type: 'CPI', event: 'An app install or first qualifying action.', points: ['Earn rewards for games, cash back and simple tasks', 'Free to download', 'Works on iPhone and Android'] },
  'paid-surveys': { name: 'Paid Surveys', vertical: 'Side Income', payout_type: 'CPA', event: 'A completed signup on a survey platform.', points: ['Free to join', 'Get paid for sharing your opinion', 'Cash out with gift cards or PayPal'] },
  'credit-repair': { name: 'Credit Repair', vertical: 'Credit', payout_type: 'CPA', event: 'A paid credit repair enrollment.', points: ['Professional help disputing errors on credit reports', 'Plans for different credit situations', 'Free consultation to start'] },
  'small-business-loans': { name: 'Small Business Loans', vertical: 'Business', payout_type: 'CPL', event: 'A qualified business funding lead or funded account.', points: ['Funding options for established small businesses', 'Compare lenders in one place', 'Fast decisions on qualified applications'] },
  'credit-cards': { name: 'Credit Cards', vertical: 'Cards', payout_type: 'CPA', event: 'An approved card application.', points: ['Premium travel and cash-back cards from major issuers', 'Credit-building cards for every credit profile', 'Terms and approval vary by issuer'] },
};
const FEATURED_COMPANIES = new Set(['ZenBusiness', 'OnDeck', 'American Hartford Gold', 'Tailor Brands', 'American Express Platinum', 'Biz2Credit', 'Lexington Law', 'SoFi']);

type CatalogFile = { verticals: { vertical: string; offer_slug: string; companies: { company: string; domain: string; action: string; payout?: number; pct?: number }[] }[] };
export function loadCatalog(): CatalogFile {
  try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config', 'catalog.json'), 'utf8')); } catch { return { verticals: [] }; }
}
const dollarsToCents = (n: number) => Math.round(n * 100);

/**
 * Idempotent: creates missing sheet-only offers, upgrades placeholder offer payouts to the sheet's best payout,
 * and upserts companies. Rows an admin edited (source <> 'sheet' or edited_at set) are never overwritten.
 */
export async function seedCatalog(d: Q, catalog: CatalogFile = loadCatalog()): Promise<void> {
  let sort = 200;
  for (const v of catalog.verticals) {
    const maxGross = Math.max(0, ...v.companies.filter((c) => c.payout != null).map((c) => dollarsToCents(c.payout!)));
    const meta = SHEET_OFFERS[v.offer_slug];
    if (meta) {
      const url = offerUrl(v.offer_slug);
      await d.query(
        `insert into offers (slug, name, vertical, payout_type, gross_payout_cents, payout_is_estimate, destination_url, conversion_event,
           key_points, disclosure, est_cvr, featured, sort, rules, visible, network_status)
         values ($1,$2,$3,$4,$5,false,$6,$7,$8,$9,0.03,false,$10,$11,$12,'request') on conflict (slug) do nothing`,
        [v.offer_slug, meta.name, meta.vertical, meta.payout_type, maxGross, url, meta.event, JSON.stringify(meta.points), STD_DISCLOSURE, sort++,
          'Disclose the partnership in every post (#ad or "paid partner"). No income or approval guarantees. No paying people to sign up.', url !== ''],
      );
    }
    // Placeholder (estimated) payouts become the sheet's confirmed best payout. Business Registration stays at its confirmed $700.
    if (maxGross > 0 && v.offer_slug !== 'business-registration') {
      await d.query(`update offers set gross_payout_cents=$2, payout_is_estimate=false where slug=$1 and payout_is_estimate`, [v.offer_slug, maxGross]);
    }
    const offer = (await d.query<{ id: string }>(`select id from offers where slug=$1`, [v.offer_slug]))[0];
    if (!offer) continue;
    const ranked = [...v.companies].sort((a, b) => (b.payout ?? 0) - (a.payout ?? 0));
    for (const [i, c] of ranked.entries()) {
      await d.query(
        `insert into offer_companies (offer_id, company, domain, action, gross_payout_cents, revshare_pct, sort, featured, source)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'sheet')
         on conflict (offer_id, company, action) do update set domain=excluded.domain, gross_payout_cents=excluded.gross_payout_cents,
           revshare_pct=excluded.revshare_pct, sort=excluded.sort, featured=excluded.featured
         where offer_companies.source='sheet' and offer_companies.edited_at is null`,
        [offer.id, c.company, c.domain, c.action, c.payout != null ? dollarsToCents(c.payout) : null, c.pct ?? null, i + 1, FEATURED_COMPANIES.has(c.company)],
      );
    }
  }
}

const STD_DISCLOSURE = 'I may earn a commission if you sign up through my link. Terms and eligibility apply; not financial advice.';

export async function ensureDefaults(d: Exec): Promise<void> {
  const defaults = { ...DEFAULT_SETTINGS, booking_url: process.env.BOOKING_URL ?? privateConfig().booking_url ?? '', owner_name_tokens: process.env.OWNER_NAME_TOKENS ? process.env.OWNER_NAME_TOKENS.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) : (privateConfig().owner_name_tokens ?? []) };
  // Brand was chosen: replace the placeholder brand in existing databases.
  await d.query(`update settings set value=$1 where key='brand' and (value->>'pending_choice')::boolean is true`, [JSON.stringify(DEFAULT_SETTINGS.brand)]);
  await d.query(`update settings set value=$1 where key='legal_entity' and value = '""'::jsonb`, [JSON.stringify(DEFAULT_SETTINGS.legal_entity)]);
  // Migrate the pre-research placeholder template to the confirmed AdsByMoney format.
  await d.query(`update settings set value=$1 where key='subid_template' and value = '"sub1={click_id}&sub2={partner_slug}&sub3={sub_slug}"'::jsonb`,
    [JSON.stringify(DEFAULT_SETTINGS.subid_template)]);
  for (const [key, value] of Object.entries(defaults)) {
    await d.query(`insert into settings(key, value) values ($1, $2) on conflict (key) do nothing`, [key, JSON.stringify(value)]);
  }
  const all = [
    ...DEFAULT_OFFERS,
    ...EXTRA.map(([slug, name, campaign, vertical, payout_type, gross, lo, hi, featured, event], i) => ({
      slug, name, campaign, vertical, payout_type, gross, estimate: true, url: '', featured, sort: 10 + i, cvr: 0.03, event,
      epc: lo == null ? null : [lo, hi], points: [] as string[], hooks: [] as string[], best: ['Long-form video', 'Email list'], banned: ['Incentivized traffic'],
    })),
  ];
  for (const o of all as any[]) {
    const url = offerUrl(o.slug) || o.url;
    await d.query(
      `insert into offers (slug, name, vertical, payout_type, gross_payout_cents, payout_is_estimate, destination_url,
        conversion_event, key_points, hooks, best_traffic, banned_traffic, disclosure, est_cvr, featured, sort, rules,
        network_campaign, epc_low_cents, epc_high_cents, visible)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
       on conflict (slug) do update set
         network_campaign = coalesce(offers.network_campaign, excluded.network_campaign),
         epc_low_cents = coalesce(offers.epc_low_cents, excluded.epc_low_cents),
         epc_high_cents = coalesce(offers.epc_high_cents, excluded.epc_high_cents),
         destination_url = case when offers.destination_url = '' then excluded.destination_url else offers.destination_url end`,
      [o.slug, o.name, o.vertical, o.payout_type, o.gross, o.estimate, url, o.event, JSON.stringify(o.points),
        JSON.stringify(o.hooks), JSON.stringify(o.best), JSON.stringify(o.banned), STD_DISCLOSURE, o.cvr, o.featured, o.sort,
        'Disclose the partnership in every post (#ad or "paid partner"). No income or approval guarantees. No paying people to sign up.',
        o.campaign, o.epc?.[0] ?? null, o.epc?.[1] ?? null, url !== ''],
    );
  }
  await seedCatalog(d);
  // Never show (or redirect) an offer without a tracking link.
  await d.query(`update offers set visible=false where destination_url = ''`);
  // One-time offer migrations (bump OFFERS_MIGRATION to add more). v1: the Business Registration comparison page
  // shows the publisher's own name, so creators get the ZenBusiness direct link instead. Old Business Registration
  // links keep working and land on ZenBusiness; ledger history is untouched.
  const OFFERS_MIGRATION = 1;
  const om = Number((await d.query(`select value from settings where key='offers_migration'`))[0]?.value ?? 0);
  if (om < 1) {
    await d.query(`update offers set name='ZenBusiness — LLC Formation', featured=true, sort=1, gross_payout_cents=70000,
      payout_is_estimate=false, link_safe=true where slug='zenbusiness'`);
    await d.query(`update offers set link_safe=true where slug='payroll-software'`);
    // Every other AdsByMoney /pr/ link lands on a Money.com comparison page that can show the owner's name:
    // route those through our branded comparison page instead.
    await d.query(`update offers set destination_mode='comparison'
      where destination_url ~* '^https?://secure[.]money[.]com/pr/' and slug not in ('zenbusiness','payroll-software') and coalesce(link_safe, false) = false`);
    await d.query(`update offers set visible=false, featured=false, link_safe=false,
      redirect_to_offer_id=(select id from offers where slug='zenbusiness') where slug='business-registration'`);
  }
  if (om < OFFERS_MIGRATION) {
    await d.query(`insert into settings(key,value) values ('offers_migration',$1) on conflict (key) do update set value=excluded.value, updated_at=now()`, [JSON.stringify(OFFERS_MIGRATION)]);
  }
  for (const [key, t] of Object.entries(DEFAULT_TEMPLATES)) {
    await d.query(`insert into email_templates(key, subject, body) values ($1,$2,$3) on conflict (key) do nothing`, [key, t.subject, t.body]);
  }
  // The password reset email got real copy; upgrade it only where nobody edited the original one-liner.
  await d.query(`update email_templates set subject=$2, body=$3, updated_at=now() where key='password_reset' and body=$1`,
    [LEGACY_PASSWORD_RESET_BODY, DEFAULT_TEMPLATES.password_reset.subject, DEFAULT_TEMPLATES.password_reset.body]);
  // One-time template upgrades: bump TEMPLATES_VERSION when the default copy changes in a way every
  // install must pick up (e.g. removing the platform cut from creator-facing email). Overwrites stored copy once.
  const TEMPLATES_VERSION = 2;
  const tv = (await d.query(`select value from settings where key='templates_version'`))[0]?.value;
  if (Number(tv ?? 1) < TEMPLATES_VERSION) {
    for (const [key, t] of Object.entries(DEFAULT_TEMPLATES)) {
      await d.query(`update email_templates set subject=$2, body=$3, updated_at=now() where key=$1`, [key, t.subject, t.body]);
    }
    await d.query(`insert into settings(key,value) values ('templates_version',$1) on conflict (key) do update set value=excluded.value, updated_at=now()`, [JSON.stringify(TEMPLATES_VERSION)]);
  }
  // Owner account: created from env on first boot. OWNER_PASSWORD only sets a password when none exists yet
  // (remove the variable after first login). Admin then must enroll two-factor before /admin opens.
  const ownerEmail = process.env.OWNER_EMAIL;
  if (ownerEmail) {
    await d.query(`insert into users(email, name, role, email_verified_at) values (lower($1), 'Owner', 'owner', now()) on conflict (email) do nothing`, [ownerEmail]);
    const pw = process.env.OWNER_PASSWORD;
    if (pw && pw.length >= 12) {
      const { hashPassword } = await import('./auth');
      await d.query(`update users set password_hash=$2 where email=lower($1) and password_hash is null`, [ownerEmail, hashPassword(pw)]);
    }
  }
}
