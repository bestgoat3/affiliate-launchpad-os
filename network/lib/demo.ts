import crypto from 'node:crypto';
import { q, tx } from './db';
import { hashPassword } from './auth';
import { ingestConversion } from './ledger';
import { shortCode } from './tracking';

// Demo data: clearly flagged with is_demo, never mixed into real totals, wiped in one click.
const NAMES = ['Jordan Rivers', 'Maya Chen', 'Andre Wallace', 'Priya Patel', 'Luis Romero', 'Tasha Brooks', 'Ken Okafor', 'Sofia Marin'];
const SOURCES = ['tiktok', 'instagram', 'youtube', 'email', 'facebook', 'x', 'threads', 'link-in-bio', 'direct', 'snapchat', 'google'];
const DEVICES: [string, string, string][] = [['mobile', 'iOS', 'Instagram'], ['mobile', 'Android', 'Chrome'], ['mobile', 'iOS', 'TikTok'], ['mobile', 'iOS', 'Safari'], ['desktop', 'macOS', 'Safari'], ['desktop', 'Windows', 'Chrome'], ['tablet', 'iOS', 'Safari']];
// Realistic local-time click curve (report timezone): quiet overnight, lunch bump, evening peak.
const HOUR_WEIGHTS = [2, 1, 1, 1, 1, 2, 3, 5, 6, 6, 7, 8, 9, 8, 7, 7, 8, 9, 11, 13, 14, 13, 9, 5];
const GEO: [string, string | null][] = [['US', 'CA'], ['US', 'TX'], ['US', 'FL'], ['US', 'NY'], ['US', 'GA'], ['US', 'IL'], ['US', 'NC'], ['US', 'AZ'], ['US', 'OH'], ['US', 'NJ'], ['CA', 'ON'], ['GB', null], ['AU', null]];
const DEMO_OFFERS = 10;
const DAYS = 60;

type DemoOffer = { id: string; slug: string; gross: number; cvr: number; companies: { key: string; gross: number | null }[] };

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
function pick<T>(r: () => number, arr: readonly T[]): T { return arr[Math.floor(r() * arr.length)]; }
function weighted(r: () => number, w: readonly number[]): number {
  let x = r() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return i; }
  return w.length - 1;
}

/** The `?co=` key the comparison redirect records on a click (utm.co, see lib/redirect.ts). */
export function companyKey(name: string): string { return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80); }

/**
 * Offers the demo traffic runs on. Deliberately independent of visibility and link readiness (offer_link_ready,
 * destination_mode, link_safe): demo rows only READ offers, so a fresh install without tracking links still gets a
 * full demo and no real offer setting is ever touched. ZenBusiness first, then visible offers, then comparison offers.
 */
async function demoOffers(): Promise<DemoOffer[]> {
  // Comparison offers (explicit/auto mode, or a multi-company list that is not a confirmed direct link) get clicks
  // with a company key, like real clicks from the branded comparison page. Retired offers (redirected) are skipped.
  const rows = await q(`select o.id, o.slug, coalesce(o.gross_payout_cents, 0) gross, coalesce(o.est_cvr, 0.03) cvr,
      case when o.destination_mode <> 'direct' or (not coalesce(o.link_safe, false)
          and (select count(*) from offer_companies c where c.offer_id = o.id and c.visible) >= 2) then
        coalesce((select json_agg(json_build_object('company', c.company, 'gross', c.gross_payout_cents) order by c.featured desc, c.sort, c.company)
          from offer_companies c where c.offer_id = o.id and c.visible), '[]'::json)
      else '[]'::json end companies
    from offers o where coalesce(o.gross_payout_cents, 0) > 0 and o.redirect_to_offer_id is null
    order by (o.slug = 'zenbusiness') desc, o.visible desc,
      (exists (select 1 from offer_companies c where c.offer_id = o.id and c.visible)) desc, o.sort, o.slug
    limit ${DEMO_OFFERS}`);
  return rows.map((o: any) => {
    const seen = new Set<string>();
    const list = (typeof o.companies === 'string' ? JSON.parse(o.companies) : o.companies) as { company: string; gross: number | null }[];
    const companies = list.map((c) => ({ key: companyKey(c.company), gross: c.gross == null ? null : Number(c.gross) }))
      .filter((c) => c.key && !seen.has(c.key) && !!seen.add(c.key)).slice(0, 8);
    return { id: o.id, slug: o.slug, gross: Number(o.gross), cvr: Math.max(0.01, Math.min(0.08, Number(o.cvr) || 0.03)), companies };
  });
}

/** Multi-row insert in chunks (thousands of demo clicks in a few statements). */
async function insertRows(table: string, cols: string[], rows: unknown[][], chunk = 250) {
  for (let i = 0; i < rows.length; i += chunk) {
    const params: unknown[] = [];
    const values = rows.slice(i, i + chunk).map((row) => `(${row.map((v) => { params.push(v); return `$${params.length}`; }).join(',')})`).join(',');
    await q(`insert into ${table}(${cols.join(',')}) values ${values}`, params);
  }
}

export async function seedDemo(): Promise<{ partners: number; clicks: number; conversions: number }> {
  await wipeDemo();
  const r = rng(42);
  const offers = await demoOffers();
  const pw = hashPassword('demo-password-123');
  const now = Date.now();
  // Start of today in the report timezone, so click hours follow the local curve on every chart.
  const dayStart = Number((await q(`select extract(epoch from (date_trunc('day', now() at time zone report_tz()) at time zone report_tz()))::float8 s`))[0].s) * 1000;
  const when = (): number => {
    for (;;) {
      const d = Math.floor(Math.pow(r(), 1.35) * DAYS); // busier recently: the network is growing
      const t = dayStart - d * 86400_000 + weighted(r, HOUR_WEIGHTS) * 3600_000 + Math.floor(r() * 3600) * 1000;
      if (t < now - 60_000) return t;
    }
  };
  let clicks = 0, conversions = 0;
  for (const [i, name] of NAMES.entries()) {
    const slug = 'demo-' + name.toLowerCase().split(' ')[0];
    const email = `${slug}@demo.invalid`;
    const cut = i % 3 === 0 ? 2500 : 3000;
    const partnerId = await tx(async (t) => {
      const u = (await t.query(`insert into users(email, name, role, password_hash, email_verified_at) values ($1,$2,'partner',$3,now()) returning id`, [email, name, pw]))[0];
      const p = (await t.query(`insert into partners(user_id, slug, display_name, email, status, cut_bps, tier, leaderboard_opt_in, is_demo, onboarding, created_at)
        values ($1,$2,$3,$4,'active',$5,$6,$7,true, jsonb_build_object('completed_at', now() - interval '62 days', 'agreement', jsonb_build_object('signed_at', now() - interval '62 days')), now() - interval '65 days') returning id`,
        [u.id, slug, name, email, cut, ['Associate', 'Partner', 'Senior Partner'][i % 3], i % 2 === 0]))[0];
      return p.id as string;
    });
    const weight = 1.6 - i * 0.17;
    const homeSources = [SOURCES[i % SOURCES.length], SOURCES[(i * 3 + 1) % SOURCES.length]]; // each creator has 1-2 main platforms
    const clickRows: unknown[][] = [];
    const viewRows: unknown[][] = [];
    const convs: { clickId: string; ts: number; gross: number; cvr: number }[] = [];
    for (const [oi, o] of offers.entries()) {
      if (oi > 2 && r() < 0.25) continue; // not every creator promotes every offer
      const links: { id: string; sub: string | null }[] = [];
      for (const sub of [null, 'tiktok-bio', 'ig-story']) {
        const l = (await q(`insert into links(partner_id, offer_id, label, sub_slug, code, is_demo, created_at) values ($1,$2,$3,$4,$5,true, now() - interval '61 days') returning id`,
          [partnerId, o.id, sub ?? 'Main link', sub, shortCode()]))[0];
        links.push({ id: l.id, sub });
      }
      const n = Math.max(12, Math.round((40 + r() * 160) * weight * (oi === 0 ? 1.4 : 1)));
      for (let k = 0; k < n; k++) {
        const ts = when();
        const [device, os, browser] = pick(r, DEVICES);
        const link = pick(r, links);
        const id = crypto.randomUUID();
        const src = link.sub === 'ig-story' ? 'instagram' : link.sub === 'tiktok-bio' ? 'tiktok' : r() < 0.6 ? pick(r, homeSources) : pick(r, SOURCES);
        const [country, region] = pick(r, GEO);
        // Comparison offers: the click names the company picked on the branded page (top of the list gets most clicks).
        const company = o.companies.length ? o.companies[Math.min(o.companies.length - 1, Math.floor(Math.pow(r(), 1.8) * o.companies.length))] : null;
        const utm: Record<string, string> = { source: src, ...(company ? { co: company.key } : {}) };
        clickRows.push([id, link.id, partnerId, o.id, new Date(ts).toISOString(), 'demo' + Math.floor(r() * 1e6), device, os, browser, country, region,
          JSON.stringify(utm), r() > 0.15, false, true, src]);
        const gross = company?.gross && company.gross > 0 ? company.gross : o.gross;
        // Big-ticket offers convert less often; stories convert best.
        const cvr = Math.min(0.06, o.cvr * Math.max(0.3, Math.min(1.4, 20000 / Math.max(gross, 1)))) * (link.sub === 'ig-story' ? 1.6 : 1);
        convs.push({ clickId: id, ts, gross, cvr });
      }
      // Creator-page traffic for the funnel (views -> CTA -> clicks).
      const events = Math.round(n * (1.4 + r()));
      for (let k = 0; k < events; k++) viewRows.push([partnerId, o.id, k < events * 0.75 ? 'view' : 'cta', new Date(when()).toISOString()]);
    }
    await insertRows('clicks', ['id', 'link_id', 'partner_id', 'offer_id', 'ts', 'ip_hash', 'device', 'os', 'browser', 'country', 'region', 'utm', 'is_unique', 'is_bot', 'is_demo', 'source'], clickRows);
    await insertRows('page_events', ['partner_id', 'offer_id', 'kind', 'ts'], viewRows);
    clicks += clickRows.length;
    let made = 0;
    for (const [k, c] of convs.entries()) {
      // Every demo creator has earnings: the last candidate converts if nothing else did.
      if (!(r() < c.cvr) && !(made === 0 && k === convs.length - 1)) continue;
      const occurred = Math.min(c.ts + Math.floor((5 + r() * 2000) * 60_000), now - 30_000);
      const status = (now - occurred) / 86400_000 < 10 ? 'pending' : r() < 0.08 ? 'reversed' : 'approved';
      await ingestConversion({ source: 'demo', clickId: c.clickId, externalId: `demo-${c.clickId}`, status, grossCents: c.gross, occurredAt: new Date(occurred), isDemo: true });
      conversions++; made++;
    }
    await q(`update partners set first_click_at = (select min(ts) from clicks where partner_id=$1), last_click_at = (select max(ts) from clicks where partner_id=$1) where id=$1`, [partnerId]);
  }
  // House revenue: the owner's own traffic (no creator attached). Inserted directly: it is not an unattributed
  // conversion waiting for review, so no fraud flag.
  for (let k = 0; k < 24 && offers.length; k++) {
    const o = offers[k % Math.min(4, offers.length)];
    const occurred = when();
    const status = (now - occurred) / 86400_000 < 10 ? 'pending' : 'approved';
    await q(`insert into conversions(source, dedupe_key, partner_id, offer_id, status, gross_cents, occurred_at, raw, is_demo)
      values ('demo', $1, null, $2, $3, $4, $5, '{"house":true}', true)`, [`demo:house-${k}`, o.id, status, o.gross, new Date(occurred).toISOString()]);
    conversions++;
  }
  // Demo applicants for the board.
  const stages = ['auto_scored', 'call_booked', 'call_done', 'auto_scored', 'waitlisted', 'call_booked'];
  for (const [i, st] of stages.entries()) {
    await q(`insert into applications(email, name, phone, country, state, resume_token, stage, score, score_reasons, flags, submitted_at, call_at, answers, is_demo)
      values ($1,$2,'+1555000000${i}','United States','CA',$3,$4,$5,$6,$7, now() - ($8 || ' hours')::interval, $9, $10, true)`,
      [`applicant${i}@demo.invalid`, ['Rae Thompson', 'Marcus Lee', 'Dana Ortiz', 'Chris Bell', 'Nia Grant', 'Omar Haddad'][i], crypto.randomBytes(12).toString('hex'), st,
        [82, 74, 68, 55, 41, 77][i], JSON.stringify(['Audience 42,000 followers (24/30)', 'Niche fits live offers: personal finance']), JSON.stringify(i === 4 ? ['Views far above followers. Check the profile'] : []),
        String(6 + i * 9), st === 'call_booked' ? new Date(Date.now() + (i + 1) * 3600_000 * 20).toISOString() : null,
        JSON.stringify({ socials: [{ platform: 'TikTok', handle: '@demo' + i, followers: 12000 + i * 9000, avg_views: 3000 + i * 800 }], niche: 'personal finance', hours_per_week: 6 + i, why: 'I teach my audience how to build business credit.' })]);
  }
  return { partners: NAMES.length, clicks, conversions };
}

export async function wipeDemo(): Promise<void> {
  await q(`delete from fraud_flags where partner_id in (select id from partners where is_demo)`);
  await q(`delete from fraud_flags where conversion_id in (select id from conversions where is_demo)`);
  await q(`delete from conversions where is_demo and not (raw ? 'external')`); // keep the owner's outside income
  await q(`delete from applications where is_demo`);
  const users = await q(`select user_id from partners where is_demo`);
  await q(`delete from partners where is_demo`);
  if (users.length) await q(`delete from users where id = any($1::uuid[])`, [users.map((u) => u.user_id).filter(Boolean)]);
}
