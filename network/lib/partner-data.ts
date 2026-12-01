import { asPartner, type Q } from './db';
import { getSetting, tierFor, type Tier } from './settings';
import { fmt } from './money';
import { SOURCE_LABELS, normalizeSource } from './sources';

// Every query in this file runs as the app_partner role: RLS limits rows to this partner and
// column grants make gross / cut / platform amounts unreadable.

// Period starts are midnight in the report timezone (settings.report_timezone via report_tz()), never UTC.
const startOf = (unit: 'day' | 'week' | 'month' | 'quarter' | 'year') => `(date_trunc('${unit}', now() at time zone report_tz()) at time zone report_tz())`;
export const PERIODS = { today: startOf('day'), week: startOf('week'), month: startOf('month'), quarter: startOf('quarter'), year: startOf('year') } as const;
export type Period = keyof typeof PERIODS;
/** Last 30 local days as dates, and a row's local date. */
const DAYS_30 = `generate_series((now() at time zone report_tz())::date - 29, (now() at time zone report_tz())::date, interval '1 day')`;
const localDate = (col: string) => `(${col} at time zone report_tz())::date`;

export async function partnerOverview(partnerId: string) {
  return asPartner(partnerId, async (t) => {
    const earn = (await t.query(`select
        ${Object.entries(PERIODS).map(([k, v]) => `coalesce(sum(net_cents) filter (where occurred_at >= ${v} and status <> 'reversed'),0)::int as ${k}`).join(',')},
        coalesce(sum(net_cents) filter (where status='pending'),0)::int pending,
        coalesce(sum(net_cents) filter (where status='approved' and payout_id is null),0)::int approved,
        coalesce(sum(net_cents) filter (where status='paid'),0)::int paid,
        coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::int lifetime,
        coalesce(sum(net_cents) filter (where status='reversed' and kind='commission'),0)::int reversed
      from ledger`))[0];
    const traffic = (await t.query(`select count(*)::int clicks, count(*) filter (where is_unique)::int uniques,
        (select count(*)::int from ledger where kind='commission' and not sync_adj and status <> 'reversed') conversions
      from clicks where not is_bot and ts >= ${PERIODS.month}`))[0];
    const monthConv = (await t.query(`select count(*) filter (where not sync_adj)::int n, coalesce(sum(net_cents),0)::int net from ledger where kind='commission' and status <> 'reversed' and occurred_at >= ${PERIODS.month}`))[0];
    const daily = await t.query(`select to_char(d, 'Mon DD') label, coalesce(sum(l.net_cents) filter (where l.status <> 'reversed'),0)::int value
      from ${DAYS_30} d
      left join ledger l on ${localDate('l.occurred_at')} = d::date group by d order by d`);
    const dailyClicks = await t.query(`select to_char(d, 'Mon DD') label, count(c.id)::int value
      from ${DAYS_30} d
      left join clicks c on ${localDate('c.ts')} = d::date and not c.is_bot group by d order by d`);
    const me = (await t.query(`select id, slug, display_name, tier, goal_monthly_cents, leaderboard_opt_in, first_conversion_at from partners`))[0];
    const notifications = await t.query(`select id, title, body, created_at, read_at from notifications order by created_at desc limit 8`);
    const leaderboard = await t.query(`select * from partner_leaderboard()`);
    const streak = await streakDays(t);
    return { earn, traffic, monthConv, daily, dailyClicks, me, notifications, leaderboard, streak };
  });
}

async function streakDays(t: Q): Promise<number> {
  // Days are local days in the report timezone; dates come back as 'YYYY-MM-DD' text and are walked as UTC dates.
  const rows = await t.query(`select distinct ${localDate('ts')}::text d from clicks where not is_bot and ts > now() - interval '120 days'`);
  const today = (await t.query(`select (now() at time zone report_tz())::date::text d`))[0].d as string;
  let n = 0;
  const day = new Date(`${today}T00:00:00Z`);
  const set = new Set(rows.map((r) => String(r.d)));
  if (!set.has(day.toISOString().slice(0, 10))) day.setUTCDate(day.getUTCDate() - 1); // today not over yet
  while (set.has(day.toISOString().slice(0, 10))) { n++; day.setUTCDate(day.getUTCDate() - 1); }
  return n;
}

export type Dim = 'offer' | 'link' | 'source' | 'device' | 'country' | 'hour' | 'os';
const DIM_SQL: Record<Dim, string> = {
  offer: `coalesce(o.name, 'Offer no longer listed')`, link: `coalesce(lk.label, 'Main link') || ' · ' || coalesce(o.name, 'offer no longer listed')`, source: `coalesce(c.source, c.utm->>'source', 'direct')`,
  device: `coalesce(c.device, 'Unknown')`, country: `coalesce(c.country, 'Unknown')`, hour: `lpad(extract(hour from c.ts at time zone report_tz())::text, 2, '0') || ':00'`, os: `coalesce(c.os, 'Other')`,
};

export async function breakdown(partnerId: string, dim: Dim, since: string = PERIODS.month) {
  return asPartner(partnerId, (t) => t.query(`
    with cl as (
      select c.id, ${DIM_SQL[dim]} k, c.is_unique from clicks c
      left join links lk on lk.id = c.link_id
      left join partner_offer_catalog() o on o.id = c.offer_id
      where not c.is_bot and c.ts >= ${since}
    )
    select cl.k as key, count(*)::int clicks, count(*) filter (where cl.is_unique)::int uniques,
      count(l.id) filter (where not l.sync_adj)::int conversions, coalesce(sum(l.net_cents),0)::int net
    from cl left join ledger l on l.kind='commission' and l.status <> 'reversed' and l.click_id = cl.id
    group by cl.k order by net desc, clicks desc limit 25`));
}

export async function offerCatalog(partnerId: string) {
  return asPartner(partnerId, (t) => t.query(`select * from partner_offer_catalog()`));
}

export async function partnerLinks(partnerId: string) {
  return asPartner(partnerId, (t) => t.query(`
    select lk.id, lk.label, lk.sub_slug, lk.code, lk.created_at, o.slug offer_slug, o.name offer_name, o.id offer_id,
      (select count(*)::int from clicks c where c.link_id = lk.id and not c.is_bot) clicks,
      (select count(*)::int from clicks c where c.link_id = lk.id and not c.is_bot and c.ts >= ((date_trunc('day', now() at time zone report_tz()) - interval '6 days') at time zone report_tz())) clicks_7d
    from links lk join partner_offer_catalog() o on o.id = lk.offer_id where o.link_ready order by o.sort, lk.sub_slug nulls first`));
}

/** Plain-English, data-driven suggestions. */
export async function insights(partnerId: string): Promise<string[]> {
  const out: string[] = [];
  const [bySrc, byOffer, byLink] = await Promise.all([
    breakdown(partnerId, 'source', `now() - interval '30 days'`), breakdown(partnerId, 'offer', `now() - interval '30 days'`), breakdown(partnerId, 'link', `now() - interval '30 days'`),
  ]);
  const rate = (r: any) => (r.clicks ? r.conversions / r.clicks : 0);
  const linksWithData = byLink.filter((r: any) => r.clicks >= 20);
  if (linksWithData.length >= 2) {
    const s = [...linksWithData].sort((a: any, b: any) => rate(b) - rate(a));
    if (rate(s[0]) > 0 && rate(s[0]) >= rate(s[s.length - 1]) * 1.5) {
      const x = rate(s[s.length - 1]) > 0 ? `${(rate(s[0]) / rate(s[s.length - 1])).toFixed(1)}x` : 'far better than';
      out.push(`Your "${s[0].key}" link converts ${x}${x.endsWith('x') ? '' : ''} your "${s[s.length - 1].key}" link. Put more of your posts behind it.`);
    }
  }
  for (const o of byOffer as any[]) if (o.clicks >= 30 && o.conversions === 0) out.push(`You have ${o.clicks} clicks but no conversions on ${o.key} this month. Try a different hook, or explain who the offer is for before you share the link.`);
  const topSrc = (bySrc as any[]).find((r) => r.net > 0);
  if (topSrc) out.push(`Most of your earnings come from ${SOURCE_LABELS[normalizeSource(topSrc.key)] ?? topSrc.key}. Doubling down there is your fastest win.`);
  const cat = await offerCatalog(partnerId);
  const best = [...cat].filter((o: any) => o.net_epc_high_cents).sort((a: any, b: any) => b.net_epc_high_cents - a.net_epc_high_cents)[0];
  if (best && !(byOffer as any[]).some((o) => o.key === best.name)) out.push(`${best.name} has one of the highest earnings per click in the network (est. ${fmt(best.net_epc_low_cents, { cents: true })}–${fmt(best.net_epc_high_cents, { cents: true })} per click for you). You have not promoted it yet.`);
  if (!out.length) out.push('Post with your link 3 times this week. Partners who post consistently in their first month earn the most.');
  return out.slice(0, 4);
}

export async function tierInfo(lifetimeNet: number) {
  const tiers = await getSetting<Tier[]>('tiers');
  return tierFor(tiers, lifetimeNet);
}

/** Companies behind each offer, net of this partner's cut (RLS-safe security-definer function). */
export async function offerCompanies(partnerId: string) {
  return asPartner(partnerId, (t) => t.query(`select * from partner_offer_companies()`));
}

/** This partner's own access requests. */
export async function myAccessRequests(partnerId: string) {
  return asPartner(partnerId, (t) => t.query(`select offer_id, company, status, created_at from offer_access_requests`));
}
