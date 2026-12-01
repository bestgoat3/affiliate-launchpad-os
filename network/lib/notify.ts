import { q, one } from './db';
import { fmt } from './money';
import { sendEmail, alertOwner } from './email';

/**
 * Tell the partner (in-app + email) about one conversion, once. Marks the ledger row notified.
 * With next-day posting this runs from the jobs once the revenue has posted, never at ingest.
 */
export async function notifyConversion(conversionId: string): Promise<void> {
  const r = await one(`select l.id lid, l.net_cents, l.status, l.notified_at, l.occurred_at, l.occurred_at < posted_cutoff() as posted, p.id pid, p.email, p.display_name, p.is_demo, o.name offer,
      (select count(*) from ledger x where x.partner_id=p.id and x.kind='commission' and not x.sync_adj and x.notified_at is not null) as already
    from ledger l join partners p on p.id=l.partner_id left join offers o on o.id=l.offer_id
    where l.conversion_id=$1 and l.kind='commission' and not l.sync_adj`, [conversionId]);
  if (!r || r.notified_at || !r.posted) return;
  // Nothing to celebrate: reversed, $0 or negative (e.g. a first postback with amount 0).
  if (r.status === 'reversed' || Number(r.net_cents) <= 0) return;
  // Claim the row first so overlapping job runs never double-send.
  const claimed = await q(`update ledger set notified_at=now() where id=$1 and notified_at is null returning id`, [r.lid]);
  if (!claimed.length) return;
  // The partner row is readable by the partner: only reveal a first conversion once its revenue has posted.
  await q(`update partners set first_conversion_at = coalesce(first_conversion_at, $2) where id=$1`, [r.pid, r.occurred_at]);
  const net = fmt(Number(r.net_cents));
  await q(`insert into notifications(partner_id, kind, title, body) values ($1,'conversion',$2,$3)`,
    [r.pid, `+${net} on ${r.offer ?? 'an offer'}`, r.status === 'approved' ? 'Approved. It will be in your next payout.' : r.status === 'paid' ? 'Paid to your account.' : 'Pending. It moves to approved once the advertiser confirms it.']);
  if (r.is_demo) return;
  await sendEmail('conversion', r.email, { net, offer: r.offer ?? 'an offer' }, conversionId).catch(() => undefined);
  if (Number(r.already) === 0) await alertOwner(`First conversion: ${r.display_name}`, `${r.display_name} got their first conversion (${net} net on ${r.offer}).`);
}

/** Notify every conversion whose revenue has posted but has not been announced yet. */
export async function notifyPostedConversions(limit = 500): Promise<number> {
  const rows = await q<{ conversion_id: string }>(`select conversion_id from ledger
    where kind='commission' and not sync_adj and notified_at is null and status <> 'reversed' and net_cents > 0 and occurred_at < posted_cutoff()
    order by occurred_at limit $1`, [limit]);
  for (const r of rows) await notifyConversion(r.conversion_id).catch(() => undefined);
  return rows.length;
}
