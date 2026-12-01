import { q, one } from './db';
import { parseDollars, fmt } from './money';
import { getSetting } from './settings';
import { setNetworkAdjustment, offerForPartner, setConversionStatusById } from './ledger';
import { alertOwner } from './email';
import { upsertNetworkDaily, type HouseRow } from './abm-network-daily';

/** One row of AdsByMoney's SubID report for a single day. */
export interface AbmRow {
  s1?: string | null; s2?: string | null; s3?: string | null;
  campaign?: string | null; content_unit?: string | null;
  clicks?: number | string | null; earnings: string | number | null;
}

export interface DaySyncResult {
  date: string; theirs_cents: number; ours_cents: number; matched: boolean; theirs_clicks: number;
  click_keys: number; partner_keys: number; house_cents: number; changes: Record<string, number>; errors: string[];
  /** Pending conversions for this day approved automatically because the day matched AdsByMoney. */
  approved?: number;
  /** House traffic per campaign stored in network_daily (clicks + estimated conversions AdsByMoney reports for it). */
  network?: { campaigns: number; clicks: number; est_conversions: number; unmapped: string[] };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMPTY = /^(|null|none|-|n\/a)$/i;

function cents(v: AbmRow['earnings']): number {
  if (v == null) return 0;
  if (typeof v === 'number') return parseDollars(v.toFixed(2));
  const s = String(v).trim();
  return EMPTY.test(s) ? 0 : parseDollars(s);
}

/**
 * Make our revenue for `date` (report timezone) equal AdsByMoney's SubID report for that day, to the cent.
 *  - S1 = our click id  -> attributed to the creator who owns that click (their account + dedicated link)
 *  - no S1, S2 = creator slug -> attributed to that creator at partner level
 *  - neither -> house revenue (owner's own traffic), counted in admin totals only
 * Postback-created conversions stay as they are; the difference is held in one adjustment per key and day,
 * so re-running the same report is a no-op.
 */
export async function syncAbmDay(date: string, rows: AbmRow[], source: 'api' | 'csv' = 'api'): Promise<DaySyncResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new Error(`bad date ${date}`);
  const tz = (await getSetting<string>('report_timezone')) || 'America/Los_Angeles';
  const res: DaySyncResult = { date, theirs_cents: 0, ours_cents: 0, matched: false, theirs_clicks: 0, click_keys: 0, partner_keys: 0, house_cents: 0, changes: {}, errors: [] };
  const run = (await q(`insert into sync_runs(kind, status) values ('abm_day_sync','running') returning id`))[0];
  try {
    const bump = (k: string) => { res.changes[k] = (res.changes[k] ?? 0) + 1; };

    // 1. Theirs, bucketed by click / partner / house.
    const byClick = new Map<string, { cents: number; partnerId: string; offerId: string | null }>();
    const byPartner = new Map<string, number>();
    const partnerHints = new Map<string, AbmRow[]>();
    const coveredUnmatched: { s1: string; pid: string; slug: string }[] = [];
    let house = 0;
    const houseRows: HouseRow[] = [];
    const partnersBySlug = new Map((await q<{ id: string; slug: string }>(`select id, slug from partners where not is_demo`)).map((p) => [p.slug.toLowerCase(), p.id]));
    for (const [i, r] of rows.entries()) {
      let c: number;
      try { c = cents(r.earnings); } catch { res.errors.push(`row ${i + 1}: bad earnings "${r.earnings}"`); continue; }
      res.theirs_cents += c;
      res.theirs_clicks += Number(String(r.clicks ?? 0).replace(/[^0-9]/g, '')) || 0;
      const s1 = String(r.s1 ?? '').trim();
      const s2 = String(r.s2 ?? '').trim().toLowerCase();
      if (UUID.test(s1)) {
        const click = await one<{ partner_id: string; offer_id: string }>(`select partner_id, offer_id from clicks where id=$1 and not is_demo`, [s1]);
        if (click) {
          const cur = byClick.get(s1) ?? { cents: 0, partnerId: click.partner_id, offerId: click.offer_id };
          cur.cents += c; byClick.set(s1, cur); continue;
        }
      }
      const pid = !EMPTY.test(s2) ? partnersBySlug.get(s2) : undefined;
      if (pid) {
        byPartner.set(pid, (byPartner.get(pid) ?? 0) + c);
        partnerHints.set(pid, [...(partnerHints.get(pid) ?? []), r]);
        if (UUID.test(s1)) coveredUnmatched.push({ s1, pid, slug: s2 });
        continue;
      }
      house += c;
      houseRows.push({ campaign: r.campaign, content_unit: r.content_unit, clicks: r.clicks, cents: c });
    }
    res.house_cents = house;
    // Every metric of the report, not only earnings: clicks + estimated conversions per campaign for house traffic.
    // Refreshed on every post, so re-posting an already synced day (history backfill) fills or updates it.
    res.network = await upsertNetworkDaily(date, houseRows);

    const dayCond = `not c.is_demo and c.status <> 'reversed' and (c.occurred_at at time zone $1)::date = $2::date and c.dedupe_key not like 'net:abm-day:%'`;

    // 2. Click level: everything we hold for that click and day (postbacks) vs theirs.
    const oursClick = new Map((await q<{ click_id: string; g: number; partner_id: string; offer_id: string | null }>(
      `select c.click_id, sum(c.gross_cents)::int g, min(c.partner_id::text) partner_id, min(c.offer_id::text) offer_id from conversions c
       where ${dayCond} and c.click_id is not null group by c.click_id`, [tz, date])).map((r) => [r.click_id, r]));
    for (const id of new Set([...byClick.keys(), ...oursClick.keys()])) {
      const theirs = byClick.get(id);
      const ours = oursClick.get(id);
      const partnerId = theirs?.partnerId ?? ours?.partner_id ?? null;
      if (!partnerId) continue;
      const out = await setNetworkAdjustment({ key: `abm-day:${date}:c:${id}`, targetCents: (theirs?.cents ?? 0) - Number(ours?.g ?? 0), date, tz,
        partnerId, offerId: theirs?.offerId ?? ours?.offer_id ?? null, clickId: id, raw: { source } });
      bump(out); res.click_keys++;
    }

    // 3. Partner level (S1 missing, S2 = creator).
    const oursPartner = new Map((await q<{ partner_id: string; g: number }>(
      `select c.partner_id, sum(c.gross_cents)::int g from conversions c where ${dayCond} and c.click_id is null and c.partner_id is not null group by c.partner_id`, [tz, date]))
      .map((r) => [r.partner_id, Number(r.g)]));
    for (const pid of new Set([...byPartner.keys(), ...oursPartner.keys()])) {
      const offerId = await partnerLevelOffer(pid, partnerHints.get(pid) ?? [], tz, date, dayCond);
      const out = await setNetworkAdjustment({ key: `abm-day:${date}:p:${pid}`, targetCents: (byPartner.get(pid) ?? 0) - (oursPartner.get(pid) ?? 0), date, tz,
        partnerId: pid, offerId, raw: { source, level: 'partner' } });
      bump(out); res.partner_keys++;
    }
    // An S1 we could not match (click row never written) whose postback sits unattributed: the S2 row above already
    // credited that partner. Say so on the open flag; assigning it in admin moves the day's adjustments (no double credit).
    for (const u of coveredUnmatched) {
      await q(`update fraud_flags set detail = detail || $2 where kind='unattributed' and status='open' and position('day sync' in detail) = 0
        and conversion_id in (select id from conversions where partner_id is null and raw->>'_unmatched_click_id' = $1)`,
        [u.s1, ` Credited to ${u.slug} at partner level by the AdsByMoney day sync for ${date}; assigning it offsets that credit.`]);
    }

    // 4. House: owner's own traffic and anything with no creator.
    const oursHouse = Number((await one<{ g: number }>(`select coalesce(sum(c.gross_cents),0)::int g from conversions c where ${dayCond} and c.partner_id is null`, [tz, date]))?.g ?? 0);
    bump(await setNetworkAdjustment({ key: `abm-day:${date}:house`, targetCents: house - oursHouse, date, tz, raw: { source, level: 'house' } }));

    // 5. Verify and record.
    res.ours_cents = Number((await one<{ g: number }>(`select coalesce(sum(gross_cents),0)::int g from conversions
      where not is_demo and status <> 'reversed' and (occurred_at at time zone $1)::date = $2::date`, [tz, date]))?.g ?? 0);
    res.matched = res.ours_cents === res.theirs_cents && res.errors.length === 0;
    const conv = Number((await one<{ n: number }>(`select count(*)::int n from conversions where not is_demo and status <> 'reversed' and dedupe_key not like 'net:abm-day:%'
      and (occurred_at at time zone $1)::date = $2::date`, [tz, date]))?.n ?? 0);
    await q(`delete from reconciliations where source='abm_day' and period_start=$1::date`, [date]);
    await q(`insert into reconciliations(period_start, period_end, ours_conversions, theirs_conversions, ours_gross_cents, theirs_gross_cents, source, matched, theirs_clicks, detail)
      values ($1,$1,$2,$2,$3,$4,'abm_day',$5,$6,$7)`, [date, conv, res.ours_cents, res.theirs_cents, res.matched, res.theirs_clicks, JSON.stringify({ changes: res.changes, house_cents: house, source })]);
    // 6. A day that matches AdsByMoney to the cent is confirmed revenue: approve its pending conversions automatically
    // (same per-conversion path as the admin "approve pending" action). occurred_at is untouched, so the
    // Net-30 schedule (paid on the 30th of the following month) is unchanged.
    // Earlier matched days are swept too, so a conversion held by a quality flag is approved at the next sync once the flag is cleared.
    const approved = await approvePendingOnMatchedDays(tz);
    if (res.matched || approved) res.approved = approved;
    await q(`update sync_runs set status=$2, finished_at=now(), detail=$3 where id=$1`, [run.id, res.matched ? 'ok' : 'partial', JSON.stringify(res)]);
    if (!res.matched) await alertOwner(`AdsByMoney ${date} not matched`, `Ours ${fmt(res.ours_cents)} vs AdsByMoney ${fmt(res.theirs_cents)}. ${res.errors.join(' ')}`).catch(() => undefined);
    return res;
  } catch (e: any) {
    await q(`update sync_runs set status='failed', finished_at=now(), detail=$2 where id=$1`,
      [run.id, JSON.stringify({ date, source, error: String(e?.message ?? e) })]).catch(() => undefined);
    throw e;
  }
}

/**
 * Approve every pending, non-demo conversion that occurred before `before` (a report-timezone date, exclusive).
 * Same query and per-conversion status change as the admin approveAllPending action. Returns how many were approved.
 */
export async function approvePendingBefore(before: string): Promise<number> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(before)) throw new Error(`bad date ${before}`);
  const rows = await q<{ id: string }>(`select id from conversions where status='pending' and not is_demo and occurred_at < (($1::date)::timestamp at time zone report_tz())`, [before]);
  for (const r of rows) await setConversionStatusById(r.id, 'approved');
  return rows.length;
}

/**
 * Approve the pending, non-demo conversions (and so their ledger rows) of every report-timezone day whose latest
 * AdsByMoney day sync matched to the cent. Conversions with an open quality flag (fast or bot conversion) stay
 * pending until the owner clears the flag in the fraud queue; the next sync then approves them.
 */
export async function approvePendingOnMatchedDays(tz: string): Promise<number> {
  const rows = await q<{ id: string }>(`select c.id from conversions c where c.status='pending' and not c.is_demo
    and exists (select 1 from reconciliations r where r.source='abm_day' and r.matched and r.period_start = (c.occurred_at at time zone $1)::date)
    and not exists (select 1 from fraud_flags f where f.conversion_id=c.id and f.status='open' and f.kind <> 'unattributed')`, [tz]);
  for (const r of rows) await setConversionStatusById(r.id, 'approved');
  return rows.length;
}

/**
 * Offer for a partner-level (no S1) adjustment, so the split uses the right cut when a per-offer override exists:
 *  1. the report rows' Campaign / Content Unit when they map to exactly one offer,
 *  2. else the partner's most common offer among that day's conversions (the conversions this adjustment offsets),
 *  3. else the partner's link for the row's S3 sub slug, or their only linked offer,
 *  4. else null (partner rate).
 */
async function partnerLevelOffer(pid: string, rows: AbmRow[], tz: string, date: string, dayCond: string): Promise<string | null> {
  const t = { query: q };
  const mapped = new Set<string>();
  let unmapped = false;
  for (const r of rows) {
    const o = r.campaign || r.content_unit ? await offerByName(r) : null;
    if (o) mapped.add(o); else unmapped = true;
  }
  if (mapped.size === 1 && !unmapped) return [...mapped][0];
  const common = await one<{ offer_id: string }>(`select c.offer_id from conversions c where ${dayCond} and c.partner_id=$3 and c.offer_id is not null
    group by c.offer_id order by count(*) desc, sum(c.gross_cents) desc, c.offer_id limit 1`, [tz, date, pid]);
  if (common) return common.offer_id;
  if (mapped.size === 1) return [...mapped][0];
  return offerForPartner(t, pid, { subSlug: rows.find((r) => r.s3)?.s3 ?? null });
}

async function offerByName(r: AbmRow): Promise<string | null> {
  for (const name of [r.content_unit, r.campaign]) {
    const n = String(name ?? '').trim();
    if (!n || EMPTY.test(n)) continue;
    const o = await q<{ id: string }>(`select id from offers where lower(slug)=lower($1) or lower(name)=lower($1) or lower(network_campaign)=lower($1)`, [n]);
    if (o.length === 1) return o[0].id;
  }
  return null;
}

/** Day-by-day status for the admin Sync page. */
export async function abmDays(limit = 14) {
  return q(`select period_start::text as day, ours_gross_cents, theirs_gross_cents, theirs_clicks, matched, created_at, detail
    from reconciliations where source='abm_day' order by period_start desc limit $1`, [limit]);
}
