import { tx, q, type Q } from './db';

/**
 * Owner-only outside income shown in the owner's own portal: money earned on another network (e.g. MaxBounty), or the
 * owner's own AdsByMoney house traffic (network_daily), which never went through a creator link.
 * Every row is is_demo, so network totals, insights, the AdsByMoney day sync and payouts owed never see it (house
 * revenue is already counted once in network totals); raw.external keeps it out of the demo wipe.
 */

type Window = { s: string; e: string; days: number };

/** Inserts clicks spread over [s, e) and conversions + paid ledger rows that sum exactly to totalCents. */
async function insertIncome(t: Q, o: { partnerId: string; offerId: string | null; w: Window; clicks: number; conversions: number;
  totalCents: number; key: string; network: string; adminEmail: string; payoutId: string | null }): Promise<void> {
  let ids: { id: string; ts: string }[] = [];
  if (o.clicks > 0 && o.offerId) {
    const link = (await t.query(`select id from links where partner_id=$1 and offer_id=$2 and sub_slug is null`, [o.partnerId, o.offerId]))[0];
    ids = (await t.query(`insert into clicks (id, link_id, partner_id, offer_id, ts, device, os, browser, utm, is_unique, is_bot, is_demo)
      select gen_random_uuid(), $1, $2, $3,
        $4::timestamptz + make_interval(days => (i % $6), secs => ((i * 7919 + 30000) % 86400)),
        (array['mobile','mobile','mobile','desktop'])[1 + i % 4], (array['iOS','Android','iOS','macOS'])[1 + i % 4],
        (array['Safari','Chrome','Instagram','Chrome'])[1 + i % 4], jsonb_build_object('external', $7::text), true, false, true
      from generate_series(0, $5 - 1) i
      returning id, ts`, [link?.id ?? null, o.partnerId, o.offerId, o.w.s, o.clicks, o.w.days, o.network])) as any;
    ids.sort((x, y) => new Date(x.ts).getTime() - new Date(y.ts).getTime());
  }
  if (o.conversions <= 0 || o.totalCents <= 0) return;
  const base = Math.floor(o.totalCents / o.conversions), extra = o.totalCents - base * o.conversions;
  for (let j = 0; j < o.conversions; j++) {
    const click = ids.length ? ids[Math.floor((j * ids.length) / o.conversions)] : null;
    const cents = base + (j < extra ? 1 : 0);
    // 17 minutes after its click; with no click, noon (report time) on a day of the window. Never past the window.
    const c = (await t.query(`insert into conversions (source, dedupe_key, click_id, partner_id, offer_id, status, gross_cents, occurred_at, raw, is_demo)
      values ('manual', $1, $2, $3, $4, 'paid', $5,
        least(coalesce($6::timestamptz + interval '17 minutes', $7::timestamptz + make_interval(days => ($9::int % $10::int), hours => 12)), $8::timestamptz - interval '1 second'),
        $11, true) returning id, occurred_at`,
      [`${o.key}:${j}`, click?.id ?? null, o.partnerId, o.offerId, cents, click?.ts ?? null, o.w.s, o.w.e, j, o.w.days,
        JSON.stringify({ external: o.network, by: o.adminEmail })]))[0];
    await t.query(`insert into ledger (conversion_id, partner_id, offer_id, click_id, kind, gross_cents, cut_bps, platform_cents, net_cents, status, payout_id, occurred_at, is_demo)
      values ($1,$2,$3,$4,'commission',$5,0,0,$5,'paid',$6,$7,true)`, [c.id, o.partnerId, o.offerId, click?.id ?? null, cents, o.payoutId, c.occurred_at]);
  }
}

async function monthWindow(t: Q, month: string): Promise<Window> {
  return (await t.query(`select (($1||'-01')::date)::timestamp at time zone report_tz() s,
    ((($1||'-01')::date + interval '1 month'))::timestamp at time zone report_tz() e,
    extract(day from (($1||'-01')::date + interval '1 month' - interval '1 day'))::int days`, [month]))[0] as any;
}

async function addPayout(t: Q, partnerId: string, cents: number, reference: string, end: string, adminId: string | null): Promise<string> {
  return (await t.query(`insert into payouts(partner_id, amount_cents, status, reference, paid_at, created_by)
    values ($1,$2,'paid',$3, $4::timestamptz - interval '1 second', $5) returning id`, [partnerId, cents, reference, end, adminId]))[0].id;
}

export async function recordOutsideIncome(o: { partnerId: string; offerId: string; network: string; month: string; clicks: number;
  conversions: number; totalCents: number; key: string; adminId: string | null; adminEmail: string }): Promise<void> {
  await tx(async (t) => {
    const w = await monthWindow(t, o.month);
    const payoutId = o.totalCents > 0 ? await addPayout(t, o.partnerId, o.totalCents, `${o.network} · ${o.month} (outside income)`, w.e, o.adminId) : null;
    await insertIncome(t, { ...o, w, payoutId });
  });
}

export type HouseSummary = { totalCents: number; clicks: number; conversions: number; rows: number; noOfferCents: number; noOfferClicks: number; negativeRows: number };

/** The owner's AdsByMoney house totals for a month (report-timezone days), from network_daily. */
export async function houseMonthSummary(month: string): Promise<HouseSummary> {
  const r = (await q(`select coalesce(sum(earnings_cents) filter (where earnings_cents > 0),0)::bigint t, coalesce(sum(clicks),0)::int c,
      coalesce(sum(case when earnings_cents > 0 then greatest(est_conversions, 1) else 0 end),0)::int n, count(*)::int nrows,
      coalesce(sum(earnings_cents) filter (where offer_id is null and earnings_cents > 0),0)::bigint no_offer,
      coalesce(sum(clicks) filter (where offer_id is null),0)::int no_offer_clicks, count(*) filter (where earnings_cents < 0)::int neg
    from network_daily where to_char(day, 'YYYY-MM') = $1`, [month]))[0];
  return { totalCents: Number(r.t), clicks: r.c, conversions: r.n, rows: r.nrows, noOfferCents: Number(r.no_offer), noOfferClicks: r.no_offer_clicks, negativeRows: r.neg };
}

/** True once a month's house traffic has been copied into the owner's portal. */
export async function houseMonthImported(partnerId: string, month: string): Promise<boolean> {
  return !!(await q(`select 1 from payouts where partner_id=$1 and reference=$2 union all
    select 1 from clicks where partner_id=$1 and utm->>'external'='AdsByMoney' and to_char(ts at time zone report_tz(), 'YYYY-MM')=$3 limit 1`,
    [partnerId, `AdsByMoney · ${month} (house traffic)`, month]))[0];
}

/**
 * Copies the owner's AdsByMoney house traffic for a month into the owner's portal, one day and campaign at a time,
 * so the portal's daily chart has the same shape as the network report. One payout row covers the month.
 * Refuses to run twice for the same month.
 */
export async function importHouseMonth(o: { partnerId: string; month: string; adminId: string | null; adminEmail: string }): Promise<HouseSummary> {
  if (await houseMonthImported(o.partnerId, o.month)) throw new Error('dup');
  const sum = await houseMonthSummary(o.month);
  await tx(async (t) => {
    const rows = await t.query(`select to_char(day, 'YYYY-MM-DD') d, campaign, offer_id, clicks, earnings_cents::bigint cents, est_conversions
      from network_daily where to_char(day, 'YYYY-MM') = $1 order by day, campaign`, [o.month]);
    const mw = await monthWindow(t, o.month);
    const payoutId = sum.totalCents > 0 ? await addPayout(t, o.partnerId, sum.totalCents, `AdsByMoney · ${o.month} (house traffic)`, mw.e, o.adminId) : null;
    for (const r of rows as any[]) {
      const cents = Math.max(0, Number(r.cents));
      const w = (await t.query(`select ($1::date)::timestamp at time zone report_tz() s, ($1::date + 1)::timestamp at time zone report_tz() e, 1 days`, [r.d]))[0] as any;
      await insertIncome(t, { partnerId: o.partnerId, offerId: r.offer_id, w, clicks: Number(r.clicks) || 0,
        conversions: cents > 0 ? Math.max(1, Number(r.est_conversions) || 0) : 0, totalCents: cents,
        key: `ext:adsbymoney:${r.d}:${r.campaign}`, network: 'AdsByMoney', adminEmail: o.adminEmail, payoutId });
    }
  });
  return sum;
}
