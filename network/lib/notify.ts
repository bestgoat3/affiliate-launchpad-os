import { q, one } from './db';
import { fmt } from './money';
import { sendEmail, alertOwner } from './email';

export async function notifyConversion(conversionId: string): Promise<void> {
  const r = await one(`select l.net_cents, l.status, p.id pid, p.email, p.display_name, p.is_demo, o.name offer,
      (select count(*) from ledger where partner_id=p.id and kind='commission') as n
    from ledger l join partners p on p.id=l.partner_id left join offers o on o.id=l.offer_id
    where l.conversion_id=$1 and l.kind='commission'`, [conversionId]);
  if (!r) return;
  const net = fmt(Number(r.net_cents));
  await q(`insert into notifications(partner_id, kind, title, body) values ($1,'conversion',$2,$3)`,
    [r.pid, `+${net} on ${r.offer ?? 'an offer'}`, `Status: ${r.status}. It moves to approved once the advertiser confirms it.`]);
  if (r.is_demo) return;
  await sendEmail('conversion', r.email, { net, offer: r.offer ?? 'an offer' }, conversionId).catch(() => undefined);
  if (Number(r.n) === 1) await alertOwner(`First conversion: ${r.display_name}`, `${r.display_name} just got their first conversion (${net} net on ${r.offer}).`);
}
