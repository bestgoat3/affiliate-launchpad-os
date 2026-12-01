import { tx, q, type Q } from './db';
import { split, reversalOf, resolveCut } from './money';
import { getSetting } from './settings';
import { notifyConversion } from './notify';

export type ConvStatus = 'pending' | 'approved' | 'reversed' | 'paid';
export interface IngestInput {
  source: 'postback' | 'api' | 'csv' | 'manual' | 'demo';
  clickId?: string | null;
  partnerId?: string | null;   // used when there is no click (manual entry)
  partnerSlug?: string | null; // postback partner={s2}: used only when the click is unknown
  subSlug?: string | null;     // postback sub={s3}
  contentUnit?: string | null; // postback cu={content_unit_name}
  offerId?: string | null;
  externalId?: string | null;  // network transaction id
  status: ConvStatus;
  grossCents?: number | null;  // if absent, the offer's stored payout is used
  occurredAt?: Date;
  raw?: unknown;
  isDemo?: boolean;
}
export interface IngestResult { conversionId: string | null; created: boolean; statusChanged: boolean; unattributed?: boolean; reason?: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MACRO = /^\{.*\}$/;

async function cutFor(t: Q, partnerId: string, offerId: string | null): Promise<number> {
  const p = (await t.query(`select cut_bps from partners where id=$1`, [partnerId]))[0];
  const o = offerId ? (await t.query(`select cut_bps from partner_offer_rates where partner_id=$1 and offer_id=$2`, [partnerId, offerId]))[0] : null;
  return resolveCut({ offerOverrideBps: o?.cut_bps ?? null, partnerBps: p?.cut_bps ?? null, defaultBps: await getSetting<number>('default_cut_bps', t) });
}

/** Network / CSV / admin input may say "paid"; only recordPayout ever marks money paid. */
function inbound(status: ConvStatus): ConvStatus { return status === 'paid' ? 'approved' : status; }

/**
 * Best-effort offer for partner-level revenue (no click row): the AdsByMoney content unit / campaign name when it maps
 * to exactly one offer, else the partner's link with that sub slug, else the partner's only linked offer, else null.
 */
export async function offerForPartner(t: Q, partnerId: string, hint: { subSlug?: string | null; contentUnit?: string | null; campaign?: string | null }): Promise<string | null> {
  for (const name of [hint.contentUnit, hint.campaign]) {
    const n = (name ?? '').trim();
    if (!n || MACRO.test(n)) continue;
    const o = await t.query(`select id from offers where lower(slug)=lower($1) or lower(name)=lower($1) or lower(network_campaign)=lower($1)`, [n]);
    if (o.length === 1) return o[0].id;
  }
  const sub = (hint.subSlug ?? '').trim().toLowerCase();
  if (sub && !MACRO.test(sub)) {
    const l = await t.query(`select distinct offer_id from links where partner_id=$1 and (sub_slug=$2 or ($2='main' and sub_slug is null))`, [partnerId, sub]);
    if (l.length === 1) return l[0].offer_id;
  }
  const l = await t.query(`select distinct offer_id from links where partner_id=$1`, [partnerId]);
  return l.length === 1 ? l[0].offer_id : null;
}

async function resolveAttribution(t: Q, input: IngestInput) {
  let partnerId = input.partnerId ?? null;
  let offerId = input.offerId ?? null;
  let clickId: string | null = null;
  if (input.clickId && UUID.test(input.clickId)) {
    const c = (await t.query(`select id, partner_id, offer_id from clicks where id=$1`, [input.clickId]))[0];
    if (c) { clickId = c.id; partnerId = c.partner_id; offerId = c.offer_id; }
  }
  // Click row missing (insert failed / unknown S1) but the postback carries partner={s2}: attribute at partner level.
  const slug = (input.partnerSlug ?? '').trim();
  if (!clickId && !partnerId && slug && !MACRO.test(slug)) {
    const p = (await t.query(`select id from partners where lower(slug)=lower($1) and is_demo = $2`, [slug, !!input.isDemo]))[0];
    if (p) { partnerId = p.id; offerId = offerId ?? (await offerForPartner(t, p.id, { subSlug: input.subSlug, contentUnit: input.contentUnit })); }
  }
  return { partnerId, offerId, clickId };
}

/** Insert a new conversion (+ commission, or the unattributed flag). Returns null when `onConflictNothing` lost a race. */
async function createConversion(t: Q, input: IngestInput, a: { partnerId: string | null; offerId: string | null; clickId: string | null },
  dedupeKey: string, gross: number, onConflictNothing = false): Promise<{ conv: any; unattributed: boolean } | null> {
  const occurred = input.occurredAt ?? new Date();
  // Keep an S1 we could not match so the day sync / admin can recognise this conversion later.
  const raw = { ...((input.raw as object) ?? {}), ...(input.clickId && !a.clickId ? { _unmatched_click_id: input.clickId } : {}) };
  const conv = (await t.query(
    `insert into conversions (source, dedupe_key, click_id, partner_id, offer_id, status, gross_cents, occurred_at, raw, is_demo)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ${onConflictNothing ? 'on conflict (dedupe_key) do nothing' : ''} returning *`,
    [input.source, dedupeKey, a.clickId, a.partnerId, a.offerId, inbound(input.status), gross, occurred, JSON.stringify(raw), !!input.isDemo],
  ))[0];
  if (!conv) return null;
  if (!a.partnerId) {
    await t.query(`insert into fraud_flags(kind, conversion_id, detail) values ('unattributed', $1, $2)`,
      [conv.id, `Conversion ${input.externalId ?? ''} has no matching click. Assign it to a partner in admin.`]);
    return { conv, unattributed: true };
  }
  await writeCommission(t, conv, a.partnerId, a.offerId, gross, new Date(conv.occurred_at), !!input.isDemo);
  await qualityChecks(t, conv, a.clickId);
  return { conv, unattributed: false };
}

/**
 * Idempotent conversion ingestion. The same (source, external id) or (click, event) is never counted twice.
 * Status changes are mirrored onto the ledger through settleToTarget (reversals claw back, restores re-credit).
 */
export async function ingestConversion(input: IngestInput): Promise<IngestResult> {
  const res = await tx(async (t) => {
    const a = await resolveAttribution(t, input);
    const dedupeKey = input.externalId ? `${input.source === 'demo' ? 'demo' : 'net'}:${input.externalId}` : a.clickId ? `click:${a.clickId}` : null;
    if (!dedupeKey) return { conversionId: null, created: false, statusChanged: false, reason: 'no click_id or transaction id' } as IngestResult;

    const status = inbound(input.status);
    const onExisting = async (existing: any): Promise<IngestResult> => {
      if (existing.status === status || (existing.status === 'paid' && status === 'approved')) return { conversionId: existing.id, created: false, statusChanged: false };
      await applyStatus(t, existing, status, input.raw);
      return { conversionId: existing.id, created: false, statusChanged: true };
    };
    const existing = (await t.query(`select * from conversions where dedupe_key=$1 for update`, [dedupeKey]))[0];
    if (existing) return onExisting(existing);
    // No transaction id: the same sale may already exist under the network's id (postback 'net:<txid>').
    // Match it by click so a CSV without a transaction column never books the sale twice.
    if (!input.externalId && a.clickId) {
      const same = await t.query(`select * from conversions where click_id=$1 and dedupe_key not like 'net:abm-day:%' order by created_at for update`, [a.clickId]);
      if (same.length === 1) return onExisting(same[0]);
      if (same.length > 1) return { conversionId: same[0].id, created: false, statusChanged: false, reason: 'click already has several conversions; add a transaction id column' } as IngestResult;
    }

    let gross = input.grossCents ?? null;
    if (gross == null && a.offerId) gross = (await t.query(`select gross_payout_cents from offers where id=$1`, [a.offerId]))[0]?.gross_payout_cents ?? 0;
    const made = await createConversion(t, { ...input, status }, a, dedupeKey, gross ?? 0, true);
    // Lost an insert race to a concurrent identical postback: treat it as a repeat.
    if (!made) return onExisting((await t.query(`select * from conversions where dedupe_key=$1 for update`, [dedupeKey]))[0]);
    return { conversionId: made.conv.id, created: true, statusChanged: false, ...(made.unattributed ? { unattributed: true } : {}) } as IngestResult;
  });
  await notifyIfPosted(res);
  return res;
}

// Notify only once the revenue has posted (instant mode: now; next-day mode: the hourly job after midnight).
async function notifyIfPosted(res: IngestResult) {
  if (res.created && !res.unattributed && res.conversionId) {
    const posted = (await q(`select occurred_at < posted_cutoff() as p from conversions where id=$1`, [res.conversionId]))[0]?.p;
    if (posted) await notifyConversion(res.conversionId).catch(() => undefined);
  }
}

async function writeCommission(t: Q, conv: any, partnerId: string, offerId: string | null, gross: number, occurred: Date, isDemo: boolean) {
  const s = split(gross, await cutFor(t, partnerId, offerId));
  await t.query(
    `insert into ledger (conversion_id, partner_id, offer_id, kind, gross_cents, cut_bps, platform_cents, net_cents, status, occurred_at, is_demo, click_id, sync_adj)
     values ($1,$2,$3,'commission',$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [conv.id, partnerId, offerId, s.gross_cents, s.cut_bps, s.platform_cents, s.net_cents, inbound(conv.status), occurred, isDemo, conv.click_id ?? null,
      String(conv.dedupe_key ?? '').startsWith('net:abm-day:')],
  );
  if (conv.status === 'reversed') await settleToTarget(t, conv, 0);
  // partners.first_conversion_at is set when the revenue posts (notifyConversion), never at ingest.
}

/**
 * The one place money for a conversion changes. Makes the partner's credited gross for this conversion
 * (sum of all non-cancelled ledger rows) equal `targetGrossCents`, split at the commission's cut_bps.
 *  - Unpaid rows are derived state: unpaid adjustment / reversal rows are dropped and the unpaid commission is rewritten.
 *  - Paid rows (in a payout) are never edited; the difference is booked as a new 'adjustment' row that nets
 *    into the next payout (negative = clawback, always approved; positive follows the conversion status).
 *  - A reversed conversion whose commission is unpaid cancels it: commission + mirror 'reversal' row, both 'reversed'.
 * Every row is dated at the conversion's occurred_at, so per-day totals match the network's daily report.
 * Used for amount changes, reversals (target 0) and restores (target = conversion gross).
 */
export async function settleToTarget(t: Q, conv: Record<string, any>, targetGrossCents: number): Promise<'none' | 'resplit' | 'adjusted' | 'unchanged'> {
  const cur = (await t.query(`select * from conversions where id=$1`, [conv.id]))[0];
  const c = (await t.query(`select * from ledger where conversion_id=$1 and kind='commission' for update`, [conv.id]))[0];
  if (!cur || !c) return 'none';
  const cancel = cur.status === 'reversed';
  const live: ConvStatus = cur.status === 'paid' ? 'approved' : cur.status;
  const occurred = cur.occurred_at;
  const commissionPaid = c.payout_id != null || c.status === 'paid';
  await t.query(`delete from ledger where conversion_id=$1 and kind <> 'commission' and payout_id is null and status <> 'paid'`, [conv.id]);
  const paidGross = Number((await t.query(`select coalesce(sum(gross_cents),0)::bigint g from ledger where conversion_id=$1 and (payout_id is not null or status='paid')`, [conv.id]))[0].g);

  if (!commissionPaid) {
    if (cancel && paidGross === 0) {
      await t.query(`update ledger set status='reversed', occurred_at=$2 where id=$1`, [c.id, occurred]);
      const r = reversalOf({ gross_cents: c.gross_cents, cut_bps: c.cut_bps, platform_cents: c.platform_cents, net_cents: c.net_cents });
      await t.query(
        `insert into ledger (conversion_id, partner_id, offer_id, kind, gross_cents, cut_bps, platform_cents, net_cents, status, occurred_at, is_demo, click_id)
         values ($1,$2,$3,'reversal',$4,$5,$6,$7,'reversed',$8,$9,$10)`,
        [conv.id, c.partner_id, c.offer_id, r.gross_cents, r.cut_bps, r.platform_cents, r.net_cents, occurred, c.is_demo, c.click_id],
      );
      return 'resplit';
    }
    const s = split(targetGrossCents - paidGross, c.cut_bps);
    await t.query(`update ledger set gross_cents=$2, platform_cents=$3, net_cents=$4, status=$5, occurred_at=$6 where id=$1`,
      [c.id, s.gross_cents, s.platform_cents, s.net_cents, cancel ? 'approved' : live, occurred]);
    return 'resplit';
  }
  const d = split(targetGrossCents - paidGross, c.cut_bps);
  if (d.gross_cents === 0) return 'unchanged';
  const st = d.gross_cents < 0 || cancel || live === 'approved' ? 'approved' : 'pending';
  await t.query(`insert into ledger (conversion_id, partner_id, offer_id, kind, gross_cents, cut_bps, platform_cents, net_cents, status, occurred_at, is_demo, click_id)
    values ($1,$2,$3,'adjustment',$4,$5,$6,$7,$8,$9,$10,$11)`,
    [conv.id, c.partner_id, c.offer_id, d.gross_cents, d.cut_bps, d.platform_cents, d.net_cents, st, occurred, c.is_demo, c.click_id]);
  return 'adjusted';
}

async function applyStatus(t: Q, conv: any, status: ConvStatus, raw: unknown) {
  status = inbound(status);
  // A paid conversion stays 'paid' unless the network reverses it.
  const next = conv.status === 'paid' && status !== 'reversed' ? 'paid' : status;
  await t.query(`update conversions set status=$2, updated_at=now(), raw = raw || jsonb_build_object('status_update_' || extract(epoch from clock_timestamp())::bigint, $3::jsonb) where id=$1`,
    [conv.id, next, JSON.stringify(raw ?? {})]);
  await settleToTarget(t, conv, next === 'reversed' ? 0 : Number(conv.gross_cents));
}

async function qualityChecks(t: Q, conv: any, clickId: string | null) {
  if (!clickId) return;
  const c = (await t.query(`select ts, is_bot from clicks where id=$1`, [clickId]))[0];
  if (!c) return;
  const secs = (new Date(conv.occurred_at).getTime() - new Date(c.ts).getTime()) / 1000;
  if (secs >= 0 && secs < 10) {
    await t.query(`insert into fraud_flags(kind, partner_id, click_id, conversion_id, detail) values ('fast_conversion',$1,$2,$3,$4)`,
      [conv.partner_id, clickId, conv.id, `Converted ${Math.round(secs)}s after click. Too fast for a real application.`]);
  }
  if (c.is_bot) {
    await t.query(`insert into fraud_flags(kind, partner_id, click_id, conversion_id, detail) values ('bot_conversion',$1,$2,$3,'Conversion on a click with a bot user agent.')`,
      [conv.partner_id, clickId, conv.id]);
  }
}

/**
 * AdsByMoney postback semantics: one transaction can post several times; {amount} is the latest TOTAL payout
 * for that transaction (overwrite). There is no status macro.
 *  - first post: create with status = postback_default_status (default 'pending'); amount 0 -> nothing to pay, recorded as reversed
 *  - later post, same amount: no-op (idempotent)
 *  - later post, new amount > 0: settle to the new amount (unpaid: rewrite the commission; paid: adjustment row for the delta)
 *  - later post, amount 0: reversal / clawback (settle to 0)
 * One transaction: insert … on conflict (dedupe_key) do nothing, then select … for update, so racing first
 * postbacks with different amounts serialise and the later one wins.
 */
export async function upsertNetworkAmount(input: {
  source: 'postback' | 'csv'; txid: string; clickId?: string | null; partnerSlug?: string | null; subSlug?: string | null; contentUnit?: string | null;
  amountCents: number; occurredAt?: Date; raw?: unknown;
}): Promise<IngestResult & { action: string }> {
  const dedupeKey = `net:${input.txid}`;
  const res = await tx(async (t): Promise<IngestResult & { action: string }> => {
    const defaultStatus = inbound((await getSetting<ConvStatus>('postback_default_status', t)) ?? 'pending');
    let conv = (await t.query(`select * from conversions where dedupe_key=$1 for update`, [dedupeKey]))[0];
    if (!conv) {
      const ing: IngestInput = { source: input.source, clickId: input.clickId, partnerSlug: input.partnerSlug, subSlug: input.subSlug, contentUnit: input.contentUnit,
        externalId: input.txid, status: input.amountCents > 0 ? defaultStatus : 'reversed', occurredAt: input.occurredAt, raw: input.raw };
      const made = await createConversion(t, ing, await resolveAttribution(t, ing), dedupeKey, Math.max(0, input.amountCents), true);
      if (made) return { conversionId: made.conv.id, created: true, statusChanged: false, ...(made.unattributed ? { unattributed: true } : {}), action: 'created' };
      conv = (await t.query(`select * from conversions where dedupe_key=$1 for update`, [dedupeKey]))[0];
    }
    const base = { conversionId: conv.id as string, created: false };
    if (input.amountCents <= 0) {
      if (conv.status === 'reversed') return { ...base, statusChanged: false, action: 'unchanged' };
      await applyStatus(t, conv, 'reversed', input.raw);
      return { ...base, statusChanged: true, action: 'reversed' };
    }
    if (Number(conv.gross_cents) === input.amountCents && conv.status !== 'reversed') return { ...base, statusChanged: false, action: 'unchanged' };
    const restoredStatus: ConvStatus = conv.status === 'reversed' ? defaultStatus : conv.status;
    await t.query(`update conversions set gross_cents=$2, status=$3, updated_at=now(), raw = raw || jsonb_build_object('update_' || extract(epoch from clock_timestamp())::bigint, $4::jsonb) where id=$1`,
      [conv.id, input.amountCents, restoredStatus, JSON.stringify(input.raw ?? {})]);
    const out = await settleToTarget(t, conv, input.amountCents);
    return { ...base, statusChanged: true, action: out === 'none' ? 'updated-unattributed' : out };
  });
  await notifyIfPosted(res);
  return res;
}

/**
 * Assign an unattributed conversion to a partner (admin action). If the AdsByMoney day sync already covered this
 * conversion's day, it counted the money as house revenue or credited it at partner level (S2). The day's house and
 * partner adjustments move by the same amount, so the partner is never credited twice and the day stays matched.
 */
export async function assignConversion(conversionId: string, partnerId: string, offerId: string): Promise<void> {
  await tx(async (t) => {
    const conv = (await t.query(`update conversions set partner_id=$2, offer_id=$3, updated_at=now() where id=$1 and partner_id is null returning *`, [conversionId, partnerId, offerId]))[0];
    if (!conv) throw new Error('Conversion not found or already assigned');
    await writeCommission(t, conv, partnerId, offerId, conv.gross_cents, new Date(conv.occurred_at), conv.is_demo);
    await t.query(`update fraud_flags set status='cleared' where conversion_id=$1 and kind='unattributed'`, [conversionId]);
    if (conv.is_demo || conv.status === 'reversed' || String(conv.dedupe_key).startsWith('net:abm-day:')) return;
    const tz = (await getSetting<string>('report_timezone', t)) || 'America/Los_Angeles';
    const day = (await t.query(`select (($1::timestamptz) at time zone $2)::date::text d`, [conv.occurred_at, tz]))[0].d as string;
    if (!(await t.query(`select 1 from reconciliations where source='abm_day' and period_start=$1::date`, [day]))[0]) return;
    const g = Number(conv.gross_cents);
    const cur = async (key: string) => Number((await t.query(`select gross_cents from conversions where dedupe_key=$1`, [`net:${key}`]))[0]?.gross_cents ?? 0);
    const hk = `abm-day:${day}:house`, pk = `abm-day:${day}:p:${partnerId}`;
    await setNetworkAdjustment({ key: hk, targetCents: (await cur(hk)) + g, date: day, tz, raw: { source: 'assign', level: 'house', conversion: conversionId } }, t);
    await setNetworkAdjustment({ key: pk, targetCents: (await cur(pk)) - g, date: day, tz, partnerId, offerId, raw: { source: 'assign', level: 'partner', conversion: conversionId } }, t);
  });
}

/** Mark all approved, unpaid ledger rows for a partner as paid in one payout. */
export async function recordPayout(partnerId: string, reference: string, actorId?: string): Promise<{ payoutId: string; amount: number } | null> {
  return tx(async (t) => {
    const rows = await t.query(`select id, net_cents, conversion_id, kind from ledger where partner_id=$1 and status='approved' and payout_id is null and occurred_at < posted_cutoff() for update`, [partnerId]);
    const amount = rows.reduce((s, r) => s + Number(r.net_cents), 0);
    if (!rows.length || amount <= 0) return null;
    const p = (await t.query(`insert into payouts(partner_id, amount_cents, reference, created_by) values ($1,$2,$3,$4) returning id`, [partnerId, amount, reference, actorId ?? null]))[0];
    await t.query(`update ledger set status = case when kind='commission' then 'paid' else status end, payout_id=$2 where id = any($1::uuid[])`, [rows.map((r) => r.id), p.id]);
    const convIds = rows.filter((r) => r.kind === 'commission').map((r) => r.conversion_id);
    await t.query(`update conversions set status='paid', updated_at=now() where id = any($1::uuid[])`, [convIds]);
    return { payoutId: p.id, amount };
  });
}

export async function owedByPartner(): Promise<{ partner_id: string; display_name: string; email: string; owed: number; pending: number }[]> {
  return q(`select p.id partner_id, p.display_name, p.email,
      coalesce(sum(l.net_cents) filter (where l.status='approved' and l.payout_id is null),0)::int owed,
      coalesce(sum(l.net_cents) filter (where l.status='pending'),0)::int pending
    from partners p left join posted_ledger l on l.partner_id=p.id
    where not p.is_demo or $1 group by p.id order by owed desc`, [true]);
}

/** Admin: change one conversion's status (mirrors onto the ledger, reversals claw back, restores re-credit). */
export async function setConversionStatusById(conversionId: string, status: ConvStatus): Promise<void> {
  await tx(async (t) => {
    const conv = (await t.query(`select * from conversions where id=$1 for update`, [conversionId]))[0];
    status = inbound(status);
    if (!conv || conv.status === status || (conv.status === 'paid' && status === 'approved')) return;
    await applyStatus(t, conv, status, { admin_status_change: status });
  });
}

/**
 * Daily AdsByMoney matching: keep one adjustment conversion per (day, key) so that, for that key and day,
 * our gross equals the network's report to the cent. `target` may be negative (we recorded more than the
 * network paid). Partner adjustments are split with the partner's cut (per-offer override when offerId is known);
 * house adjustments (owner traffic) have no ledger rows. Money moves through settleToTarget, so paid commissions
 * are never rewritten: the difference is booked as an adjustment row dated on that day.
 */
export async function setNetworkAdjustment(opts: {
  key: string; targetCents: number; date: string; tz: string;
  partnerId?: string | null; offerId?: string | null; clickId?: string | null; raw?: unknown;
}, outer?: Q): Promise<'none' | 'created' | 'unchanged' | 'resplit' | 'adjusted' | 'updated'> {
  const dedupeKey = `net:${opts.key}`;
  const run = async (t: Q): Promise<'none' | 'created' | 'unchanged' | 'resplit' | 'adjusted' | 'updated'> => {
    const existing = (await t.query(`select * from conversions where dedupe_key=$1 for update`, [dedupeKey]))[0];
    if (!existing) {
      if (opts.targetCents === 0) return 'none';
      const status = inbound((await getSetting<ConvStatus>('postback_default_status', t)) ?? 'pending');
      const conv = (await t.query(
        `insert into conversions (source, dedupe_key, click_id, partner_id, offer_id, status, gross_cents, occurred_at, raw)
         values ('api', $1, $2, $3, $4, $5, $6, ($7::date + time '12:00') at time zone $8, $9) returning *`,
        [dedupeKey, opts.clickId ?? null, opts.partnerId ?? null, opts.offerId ?? null, status, opts.targetCents, opts.date, opts.tz,
          JSON.stringify({ abm_day_sync: true, house: !opts.partnerId, ...((opts.raw as object) ?? {}) })],
      ))[0];
      if (opts.partnerId) await writeCommission(t, conv, opts.partnerId, opts.offerId ?? null, opts.targetCents, new Date(conv.occurred_at), false);
      return 'created';
    }
    if (Number(existing.gross_cents) === opts.targetCents) return 'unchanged';
    await t.query(`update conversions set gross_cents=$2, updated_at=now(), raw = raw || jsonb_build_object('resync_' || extract(epoch from clock_timestamp())::bigint, $3::jsonb) where id=$1`,
      [existing.id, opts.targetCents, JSON.stringify(opts.raw ?? {})]);
    const out = await settleToTarget(t, existing, opts.targetCents);
    return out === 'none' ? 'updated' : out;
  };
  return outer ? run(outer) : tx(run);
}
