import { tx } from './db';

/**
 * Owner-only outside income (money earned on another network, e.g. MaxBounty) shown in the owner's own portal.
 * Every row is is_demo, so network totals, insights, the AdsByMoney day sync and payouts owed never see it;
 * raw.external keeps it out of the demo wipe. Clicks are spread over the month; amounts sum exactly to totalCents.
 */
export async function recordOutsideIncome(o: { partnerId: string; offerId: string; network: string; month: string; clicks: number;
  conversions: number; totalCents: number; key: string; adminId: string | null; adminEmail: string }): Promise<void> {
  await tx(async (t) => {
  const link = (await t.query(`select id from links where partner_id=$1 and offer_id=$2 and sub_slug is null`, [o.partnerId, o.offerId]))[0];
  // Month bounds in the report timezone.
  const b = (await t.query(`select (($1||'-01')::date)::timestamp at time zone report_tz() s,
    ((($1||'-01')::date + interval '1 month'))::timestamp at time zone report_tz() e,
    extract(day from (($1||'-01')::date + interval '1 month' - interval '1 day'))::int days`, [o.month]))[0];
  // Clicks spread evenly over the month's days, at varied times of day.
  const ids = await t.query<{ id: string; ts: string }>(`insert into clicks (id, link_id, partner_id, offer_id, ts, device, os, browser, utm, is_unique, is_bot, is_demo)
    select gen_random_uuid(), $1, $2, $3,
      $4::timestamptz + make_interval(days => (i % $6), secs => ((i * 7919 + 30000) % 86400)),
      (array['mobile','mobile','mobile','desktop'])[1 + i % 4], (array['iOS','Android','iOS','macOS'])[1 + i % 4],
      (array['Safari','Chrome','Instagram','Chrome'])[1 + i % 4], jsonb_build_object('external', $7::text), true, false, true
    from generate_series(0, $5 - 1) i
    returning id, ts`, [link?.id ?? null, o.partnerId, o.offerId, b.s, o.clicks, b.days, o.network]);
  ids.sort((x, y) => new Date(x.ts).getTime() - new Date(y.ts).getTime());
  const payout = (await t.query(`insert into payouts(partner_id, amount_cents, status, reference, paid_at, created_by)
    values ($1,$2,'paid',$3, $4::timestamptz - interval '1 second', $5) returning id`, [o.partnerId, o.totalCents, `${o.network} · ${o.month} (outside income)`, b.e, o.adminId]))[0];
  const base = Math.floor(o.totalCents / o.conversions), extra = o.totalCents - base * o.conversions;
  for (let j = 0; j < o.conversions; j++) {
    const click = ids[Math.floor((j * ids.length) / o.conversions)];
    const cents = base + (j < extra ? 1 : 0);
    const c = (await t.query(`insert into conversions (source, dedupe_key, click_id, partner_id, offer_id, status, gross_cents, occurred_at, raw, is_demo)
      values ('manual', $1, $2, $3, $4, 'paid', $5, least($6::timestamptz + interval '17 minutes', $7::timestamptz - interval '1 second'), $8, true) returning id, occurred_at`,
      [`${o.key}:${j}`, click.id, o.partnerId, o.offerId, cents, click.ts, b.e, JSON.stringify({ external: o.network, by: o.adminEmail })]))[0];
    await t.query(`insert into ledger (conversion_id, partner_id, offer_id, click_id, kind, gross_cents, cut_bps, platform_cents, net_cents, status, payout_id, occurred_at, is_demo)
      values ($1,$2,$3,$4,'commission',$5,0,0,$5,'paid',$6,$7,true)`, [c.id, o.partnerId, o.offerId, click.id, cents, payout.id, c.occurred_at]);
  }
});
}
