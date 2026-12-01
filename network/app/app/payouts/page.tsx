import { requirePartner } from '@/lib/auth';
import { asPartner } from '@/lib/db';
import { PageHead, Pill, Empty, Stat } from '@/components/ui';
import { fmt } from '@/lib/money';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payouts' };
const TONE: Record<string, any> = { pending: 'warn', approved: 'uv', paid: 'good', reversed: 'bad' };

export default async function Payouts() {
  const { partner } = await requirePartner();
  const { rows, payouts, sums } = await asPartner(partner.id, async (t) => ({
    rows: await t.query(`select l.id, l.kind, l.net_cents, l.status, l.occurred_at, o.name offer from ledger l left join partner_offer_catalog() o on o.id=l.offer_id order by l.occurred_at desc limit 200`),
    payouts: await t.query(`select id, amount_cents, reference, paid_at from payouts order by paid_at desc`),
    sums: (await t.query(`select coalesce(sum(net_cents) filter (where status='pending'),0)::int pending,
        coalesce(sum(net_cents) filter (where status='approved' and payout_id is null),0)::int owed,
        coalesce(sum(net_cents) filter (where status='paid'),0)::int paid from ledger`))[0],
  }));
  return (
    <>
      <PageHead title="Payouts" sub="Every conversion with its status. Approved earnings are paid on the next payout date, after the advertiser pays." />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Pending approval" value={sums.pending} money />
        <Stat label="Approved, next payout" value={Math.max(0, sums.owed)} money />
        <Stat label="Paid to date" value={sums.paid} money />
      </div>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="card overflow-x-auto">
          <div className="label mb-3">Conversions</div>
          {rows.length ? <table className="table"><thead><tr><th>Date</th><th>Offer</th><th>Type</th><th>Status</th><th className="text-right">Net</th></tr></thead>
            <tbody>{rows.map((r: any) => <tr key={r.id}><td className="num whitespace-nowrap">{new Date(r.occurred_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td><td>{r.offer ?? '—'}</td><td className="capitalize">{r.kind === 'commission' ? 'Conversion' : r.kind}</td><td><Pill tone={TONE[r.status]}>{r.status}</Pill></td><td className="num text-right">{fmt(r.net_cents)}</td></tr>)}</tbody></table>
            : <Empty title="No conversions yet" body="When someone signs up through your link, it shows here as pending." />}
        </div>
        <div className="card">
          <div className="label mb-3">Payout history</div>
          {payouts.length ? <ul className="space-y-3">{payouts.map((p: any) => <li key={p.id} className="flex justify-between text-sm"><span>{new Date(p.paid_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}</span><span className="num font-semibold">{fmt(p.amount_cents)}</span></li>)}</ul>
            : <p className="text-sm text-muted">No payouts yet.</p>}
        </div>
      </div>
    </>
  );
}
