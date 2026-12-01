import { asPartner, type Q } from './db';
import { getSetting, tierFor, type Tier } from './settings';
import { fmt } from './money';

// Every query in this file runs as the app_partner role: RLS limits rows to this partner and
// column grants make gross / cut / platform amounts unreadable.

export const PERIODS = { today: `date_trunc('day', now())`, week: `date_trunc('week', now())`, month: `date_trunc('month', now())`, quarter: `date_trunc('quarter', now())`, year: `date_trunc('year', now())` } as const;
export type Period = keyof typeof PERIODS;

export async function partnerOverview(partnerId: string) {
  return asPartner(partnerId, async (t) => {
    const earn = (await t.query(`select
        ${Object.entries(PERIODS).map(([k, v]) => `coalesce(sum(net_cents) filter (where occurred_at >= ${v} and status <> 'reversed'),0)::int as ${k}`).join(',')},
        coalesce(sum(net_cents) filter (where status='pending'),0)::int pending,
        coalesce(sum(net_cents) filter (where status='approved' and kind <> 'reversal'),0)::int approved,
        coalesce(sum(net_cents) filter (where status='paid'),0)::int paid,
        coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::int lifetime,
        coalesce(sum(net_cents) filter (where status='reversed' and kind='commission'),0)::int reversed
      from ledger`))[0];
    const traffic = (await t.query(`select count(*)::int clicks, count(*) filter (where is_unique)::int uniques,
        (select count(*)::int from ledger where kind='commission' and status <> 'reversed') conversions
      from clicks where not is_bot and ts >= date_trunc('month', now())`))[0];
    const monthConv = (await t.query(`select count(*)::int n, coalesce(sum(net_cents),0)::int net from ledger where kind='commission' and status <> 'reversed' and occurred_at >= date_trunc('month', now())`))[0];
    const daily = await t.query(`select to_char(d, 'Mon DD') label, coalesce(sum(l.net_cents) filter (where l.status <> 'reversed'),0)::int value
      from generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d
      left join ledger l on date_trunc('day', l.occurred_at) = d group by d order by d`);
    const dailyClicks = await t.query(`select to_char(d, 'Mon DD') label, count(c.id)::int value
      from generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d
      left join clicks c on date_trunc('day', c.ts) = d and not c.is_bot group by d order by d`);
    const me = (await t.query(`select id, slug, display_name, tier, goal_monthly_cents, leaderboard_opt_in, first_conversion_at from partners`))[0];
    const notifications = await t.query(`select id, title, body, created_at, read_at from notifications order by created_at desc limit 8`);
    const leaderboard = await t.query(`select * from partner_leaderboard()`);
    const streak = await streakDays(t);
    return { earn, traffic, monthConv, daily, dailyClicks, me, notifications, leaderboard, streak };
  });
}

async function streakDays(t: Q): Promise<number> {
  const rows = await t.query(`select distinct date_trunc('day', ts)::date d from clicks where not is_bot and ts > now() - interval '120 days' order by d desc`);
  let n = 0;
  const day = new Date(); day.setUTCHours(0, 0, 0, 0);
  const set = new Set(rows.map((r) => new Date(r.d).toISOString().slice(0, 10)));
  if (!set.has(day.toISOString().slice(0, 10))) day.setUTCDate(day.getUTCDate() - 1); // today not over yet
  while (set.has(day.toISOString().slice(0, 10))) { n++; day.setUTCDate(day.getUTCDate() - 1); }
  return n;
}

export type Dim = 'offer' | 'link' | 'source' | 'device' | 'country' | 'hour' | 'os';
const DIM_SQL: Record<Dim, string> = {
  offer: `coalesce(o.name, '—')`, link: `coalesce(lk.label, 'Main link')`, source: `coalesce(c.source, c.utm->>'source', 'direct')`,
  device: `coalesce(c.device, 'unknown')`, country: `coalesce(c.country, '??')`, hour: `lpad(extract(hour from c.ts)::text, 2, '0') || ':00'`, os: `coalesce(c.os, 'Other')`,
};

export async function breakdown(partnerId: string, dim: Dim, since = `date_trunc('month', now())`) {
  return asPartner(partnerId, (t) => t.query(`
    with cl as (
      select c.id, ${DIM_SQL[dim]} k, c.is_unique from clicks c
      left join links lk on lk.id = c.link_id
      left join partner_offer_catalog() o on o.id = c.offer_id
      where not c.is_bot and c.ts >= ${since}
    )
    select cl.k as key, count(*)::int clicks, count(*) filter (where cl.is_unique)::int uniques,
      count(l.id)::int conversions, coalesce(sum(l.net_cents),0)::int net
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
      (select count(*)::int from clicks c where c.link_id = lk.id and not c.is_bot and c.ts >= date_trunc('day', now()) - interval '6 days') clicks_7d
    from links lk join partner_offer_catalog() o on o.id = lk.offer_id order by o.sort, lk.sub_slug nulls first`));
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
  if (topSrc) out.push(`Most of your earnings come from ${topSrc.key}. Doubling down there is your fastest win.`);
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
