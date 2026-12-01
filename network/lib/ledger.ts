import { tx, q, type Q } from './db';
import { split, reversalOf, resolveCut } from './money';
import { getSetting } from './settings';
import { notifyConversion } from './notify';

export type ConvStatus = 'pending' | 'approved' | 'reversed' | 'paid';
export interface IngestInput {
  source: 'postback' | 'api' | 'csv' | 'manual' | 'demo';
  clickId?: string | null;
  partnerId?: string | null;   // used when there is no click (manual entry)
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

async function cutFor(t: Q, partnerId: string, offerId: string | null): Promise<number> {
  const p = (await t.query(`select cut_bps from partners where id=$1`, [partnerId]))[0];
  const o = offerId ? (await t.query(`select cut_bps from partner_offer_rates where partner_id=$1 and offer_id=$2`, [partnerId, offerId]))[0] : null;
  return resolveCut({ offerOverrideBps: o?.cut_bps ?? null, partnerBps: p?.cut_bps ?? null, defaultBps: await getSetting<number>('default_cut_bps', t) });
}

/**
 * Idempotent conversion ingestion. The same (source, external id) or (click, event) is never counted twice.
 * Status changes are mirrored onto the ledger; reversals claw back via a negative ledger row.
 */
export async function ingestConversion(input: IngestInput): Promise<IngestResult> {
  const res = await tx(async (t) => {
    let partnerId = input.partnerId ?? null;
    let offerId = input.offerId ?? null;
    let clickId: string | null = null;
    if (input.clickId && UUID.test(input.clickId)) {
      const c = (await t.query(`select id, partner_id, offer_id from clicks where id=$1`, [input.clickId]))[0];
      if (c) { clickId = c.id; partnerId = c.partner_id; offerId = c.offer_id; }
    }
    const dedupeKey = input.externalId ? `${input.source === 'demo' ? 'demo' : 'net'}:${input.externalId}` : clickId ? `click:${clickId}` : null;
    if (!dedupeKey) return { conversionId: null, created: false, statusChanged: false, reason: 'no click_id or transaction id' } as IngestResult;

    const existing = (await t.query(`select * from conversions where dedupe_key=$1 for update`, [dedupeKey]))[0];
    if (existing) {
      if (existing.status === input.status) return { conversionId: existing.id, created: false, statusChanged: false };
      await applyStatus(t, existing, input.status, input.raw);
      return { conversionId: existing.id, created: false, statusChanged: true };
    }

    let gross = input.grossCents ?? null;
    if (gross == null && offerId) gross = (await t.query(`select gross_payout_cents from offers where id=$1`, [offerId]))[0]?.gross_payout_cents ?? 0;
    gross = gross ?? 0;
    const occurred = input.occurredAt ?? new Date();
    const conv = (await t.query(
      `insert into conversions (source, dedupe_key, click_id, partner_id, offer_id, status, gross_cents, occurred_at, raw, is_demo)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
      [input.source, dedupeKey, clickId, partnerId, offerId, input.status, gross, occurred, JSON.stringify(input.raw ?? {}), !!input.isDemo],
    ))[0];

    if (!partnerId) {
      await t.query(`insert into fraud_flags(kind, conversion_id, detail) values ('unattributed', $1, $2)`,
        [conv.id, `Conversion ${input.externalId ?? ''} has no matching click. Assign it to a partner in admin.`]);
      return { conversionId: conv.id, created: true, statusChanged: false, unattributed: true };
    }
    await writeCommission(t, conv, partnerId, offerId, gross, occurred, !!input.isDemo);
    await qualityChecks(t, conv, clickId);
    return { conversionId: conv.id, created: true, statusChanged: false };
  });
  // Notify only once the revenue has posted (instant mode: now; next-day mode: the hourly job after midnight).
  if (res.created && !res.unattributed && res.conversionId) {
    const posted = (await q(`select occurred_at < posted_cutoff() as p from conversions where id=$1`, [res.conversionId]))[0]?.p;
    if (posted) await notifyConversion(res.conversionId).catch(() => undefined);
  }
  return res;
}

async function writeCommission(t: Q, conv: any, partnerId: string, offerId: string | null, gross: number, occurred: Date, isDemo: boolean) {
  const s = split(gross, await cutFor(t, partnerId, offerId));
  await t.query(
    `insert into ledger (conversion_id, partner_id, offer_id, kind, gross_cents, cut_bps, platform_cents, net_cents, status, occurred_at, is_demo, click_id)
     values ($1,$2,$3,'commission',$4,$5,$6,$7,$8,$9,$10,$11)`,
    [conv.id, partnerId, offerId, s.gross_cents, s.cut_bps, s.platform_cents, s.net_cents, conv.status === 'reversed' ? 'reversed' : conv.status, occurred, isDemo, conv.click_id ?? null],
  );
  if (conv.status === 'reversed') await insertReversal(t, conv.id, false);
  await t.query(`update partners set first_conversion_at = coalesce(first_conversion_at, $2) where id=$1`, [partnerId, occurred]);
}

async function insertReversal(t: Q, conversionId: string, wasPaid: boolean) {
  const c = (await t.query(`select * from ledger where conversion_id=$1 and kind='commission'`, [conversionId]))[0];
  if (!c) return;
  const r = reversalOf({ gross_cents: c.gross_cents, cut_bps: c.cut_bps, platform_cents: c.platform_cents, net_cents: c.net_cents });
  // Unpaid: both rows marked reversed (they cancel). Paid: clawback row stays 'approved' so it nets off the next payout.
  await t.query(
    `insert into ledger (conversion_id, partner_id, offer_id, kind, gross_cents, cut_bps, platform_cents, net_cents, status, occurred_at, is_demo, click_id)
     values ($1,$2,$3,'reversal',$4,$5,$6,$7,$8,now(),$9,$10) on conflict (conversion_id, kind) where kind in ('commission','reversal') do nothing`,
    [conversionId, c.partner_id, c.offer_id, r.gross_cents, r.cut_bps, r.platform_cents, r.net_cents, wasPaid ? 'approved' : 'reversed', c.is_demo, c.click_id],
  );
}

async function applyStatus(t: Q, conv: any, status: ConvStatus, raw: unknown) {
  await t.query(`update conversions set status=$2, updated_at=now(), raw = raw || jsonb_build_object('status_update_' || extract(epoch from now())::bigint, $3::jsonb) where id=$1`,
    [conv.id, status, JSON.stringify(raw ?? {})]);
  const c = (await t.query(`select * from ledger where conversion_id=$1 and kind='commission'`, [conv.id]))[0];
  if (!c) return;
  if (status === 'reversed') {
    const wasPaid = c.status === 'paid';
    if (!wasPaid) await t.query(`update ledger set status='reversed' where id=$1`, [c.id]);
    await insertReversal(t, conv.id, wasPaid);
  } else if (c.status === 'reversed') {
    // Un-reversal (network restored it): remove the clawback, restore status.
    await t.query(`delete from ledger where conversion_id=$1 and kind='reversal' and payout_id is null`, [conv.id]);
    await t.query(`update ledger set status=$2 where id=$1`, [c.id, status]);
  } else if (c.status !== 'paid') {
    await t.query(`update ledger set status=$2 where id=$1`, [c.id, status]);
  } else {
    // Paid commission restored after a reversal: drop any clawback not yet netted off a payout.
    await t.query(`delete from ledger where conversion_id=$1 and kind='reversal' and payout_id is null`, [conv.id]);
  }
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
 *  - later post, new amount > 0: re-split. Unpaid -> rewrite the commission row (same cut_bps). Paid -> add an adjustment row for the delta.
 *  - later post, amount 0: reversal / clawback
 */
export async function upsertNetworkAmount(input: { source: 'postback' | 'csv'; txid: string; clickId?: string | null; amountCents: number; occurredAt?: Date; raw?: unknown }): Promise<IngestResult & { action: string }> {
  const dedupeKey = `net:${input.txid}`;
  const existing = (await q(`select * from conversions where dedupe_key=$1`, [dedupeKey]))[0];
  if (!existing) {
    const status = input.amountCents > 0 ? await getSetting<ConvStatus>('postback_default_status') : 'reversed';
    const r = await ingestConversion({ source: input.source, clickId: input.clickId, externalId: input.txid, status, grossCents: Math.max(0, input.amountCents), occurredAt: input.occurredAt, raw: input.raw });
    return { ...r, action: 'created' };
  }
  if (existing.gross_cents === input.amountCents && existing.status !== 'reversed') return { conversionId: existing.id, created: false, statusChanged: false, action: 'unchanged' };
  if (input.amountCents <= 0) {
    if (existing.status === 'reversed') return { conversionId: existing.id, created: false, statusChanged: false, action: 'unchanged' };
    const r = await ingestConversion({ source: input.source, externalId: input.txid, status: 'reversed', raw: input.raw });
    return { ...r, action: 'reversed' };
  }
  const action = await tx(async (t) => {
    const conv = (await t.query(`select * from conversions where id=$1 for update`, [existing.id]))[0];
    const restoredStatus: ConvStatus = conv.status === 'reversed' ? await getSetting<ConvStatus>('postback_default_status', t) : conv.status;
    await t.query(`update conversions set gross_cents=$2, status=$3, updated_at=now(), raw = raw || jsonb_build_object('update_' || extract(epoch from clock_timestamp())::bigint, $4::jsonb) where id=$1`,
      [conv.id, input.amountCents, restoredStatus, JSON.stringify(input.raw ?? {})]);
    const c = (await t.query(`select * from ledger where conversion_id=$1 and kind='commission'`, [conv.id]))[0];
    if (!c) return 'updated-unattributed';
    if (c.status === 'paid' || c.payout_id) {
      // Already paid: book the difference as an adjustment that nets into the next payout.
      const paidNet = (await t.query(`select coalesce(sum(gross_cents),0)::int g from ledger where conversion_id=$1`, [conv.id]))[0].g;
      const d = split(input.amountCents - Number(paidNet), c.cut_bps);
      if (d.gross_cents !== 0) {
        await t.query(`insert into ledger (conversion_id, partner_id, offer_id, kind, gross_cents, cut_bps, platform_cents, net_cents, status, occurred_at, is_demo, click_id)
          values ($1,$2,$3,'adjustment',$4,$5,$6,$7,'approved',now(),$8,$9)`, [conv.id, c.partner_id, c.offer_id, d.gross_cents, d.cut_bps, d.platform_cents, d.net_cents, c.is_demo, c.click_id]);
      }
      return 'adjusted';
    }
    const s = split(input.amountCents, c.cut_bps);
    await t.query(`delete from ledger where conversion_id=$1 and kind='reversal' and payout_id is null`, [conv.id]);
    await t.query(`update ledger set gross_cents=$2, platform_cents=$3, net_cents=$4, status=$5 where id=$1`, [c.id, s.gross_cents, s.platform_cents, s.net_cents, restoredStatus]);
    return 'resplit';
  });
  return { conversionId: existing.id, created: false, statusChanged: true, action };
}

/** Assign an unattributed conversion to a partner (admin action). */
export async function assignConversion(conversionId: string, partnerId: string, offerId: string): Promise<void> {
  await tx(async (t) => {
    const conv = (await t.query(`update conversions set partner_id=$2, offer_id=$3, updated_at=now() where id=$1 and partner_id is null returning *`, [conversionId, partnerId, offerId]))[0];
    if (!conv) throw new Error('Conversion not found or already assigned');
    await writeCommission(t, conv, partnerId, offerId, conv.gross_cents, new Date(conv.occurred_at), conv.is_demo);
    await t.query(`update fraud_flags set status='cleared' where conversion_id=$1 and kind='unattributed'`, [conversionId]);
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

/** Admin: change one conversion's status (mirrors onto the ledger, reversals claw back). */
export async function setConversionStatusById(conversionId: string, status: ConvStatus): Promise<void> {
  await tx(async (t) => {
    const conv = (await t.query(`select * from conversions where id=$1 for update`, [conversionId]))[0];
    if (!conv || conv.status === status) return;
    await applyStatus(t, conv, status, { admin_status_change: status });
  });
}

/**
 * Daily AdsByMoney matching: keep one adjustment conversion per (day, key) so that, for that key and day,
 * our gross equals the network's report to the cent. `target` may be negative (we recorded more than the
 * network paid). Partner adjustments are split with the partner's cut; house adjustments (owner traffic)
 * have no ledger rows. Paid commissions are never rewritten: the difference is booked as an adjustment row.
 */
export async function setNetworkAdjustment(opts: {
  key: string; targetCents: number; date: string; tz: string;
  partnerId?: string | null; offerId?: string | null; clickId?: string | null; raw?: unknown;
}): Promise<'none' | 'created' | 'unchanged' | 'resplit' | 'adjusted' | 'updated'> {
  const dedupeKey = `net:${opts.key}`;
  return tx(async (t) => {
    const existing = (await t.query(`select * from conversions where dedupe_key=$1 for update`, [dedupeKey]))[0];
    if (!existing) {
      if (opts.targetCents === 0) return 'none';
      const status = (await getSetting<ConvStatus>('postback_default_status', t)) ?? 'pending';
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
    const c = (await t.query(`select * from ledger where conversion_id=$1 and kind='commission'`, [existing.id]))[0];
    if (!c) return 'updated';
    if (c.status === 'paid' || c.payout_id) {
      const booked = Number((await t.query(`select coalesce(sum(gross_cents),0)::int g from ledger where conversion_id=$1`, [existing.id]))[0].g);
      const d = split(opts.targetCents - booked, c.cut_bps);
      if (d.gross_cents !== 0) {
        await t.query(`insert into ledger (conversion_id, partner_id, offer_id, kind, gross_cents, cut_bps, platform_cents, net_cents, status, occurred_at, is_demo, click_id)
          values ($1,$2,$3,'adjustment',$4,$5,$6,$7,'approved',$8,false,$9)`, [existing.id, c.partner_id, c.offer_id, d.gross_cents, d.cut_bps, d.platform_cents, d.net_cents, existing.occurred_at, c.click_id]);
      }
      return 'adjusted';
    }
    const s = split(opts.targetCents, c.cut_bps);
    await t.query(`update ledger set gross_cents=$2, platform_cents=$3, net_cents=$4 where id=$1`, [c.id, s.gross_cents, s.platform_cents, s.net_cents]);
    return 'resplit';
  });
}
