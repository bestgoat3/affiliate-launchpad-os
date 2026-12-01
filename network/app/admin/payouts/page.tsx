import { q } from '@/lib/db';
import { AdminHead, EmptyState, Kpi, TableWrap, Avatar, Banner } from '@/components/admin/kit';
import { fmt } from '@/lib/money';
import { markPaid } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payouts' };

export default async function AdminPayouts({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const owed = await q(`select p.id, p.display_name, p.email, p.is_demo, p.onboarding->'payout'->>'status' payout_status,
      coalesce(sum(l.net_cents) filter (where l.status='approved' and l.payout_id is null),0)::int owed,
      coalesce(sum(l.net_cents) filter (where l.status='pending'),0)::int pending
    from partners p join posted_ledger l on l.partner_id=p.id group by p.id having coalesce(sum(l.net_cents) filter (where l.status in ('approved','pending') and l.payout_id is null),0) <> 0 order by p.is_demo, owed desc`);
  const history = await q(`select py.*, p.display_name from payouts py join partners p on p.id=py.partner_id order by py.paid_at desc limit 100`);
  return (
    <>
      <AdminHead title="Payouts" sub="Pay partners from your payments provider, then mark them paid here. Only approved, unpaid earnings are included." right={<a href="/admin/payouts/export" className="btn-ghost btn-sm">Export owed (CSV)</a>} />
      {sp.paid && <Banner tone="good">Marked paid: {fmt(Number(sp.paid))}.</Banner>}
      {sp.nothing && <Banner tone="warn">Nothing approved to pay for that partner.</Banner>}
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi feature label="Approved, owed" value={owed.reduce((a: number, r: any) => a + (r.is_demo ? 0 : Math.max(0, r.owed)), 0)} money hint="Real partners, ready to pay" />
        <Kpi label="Still pending" value={owed.reduce((a: number, r: any) => a + (r.is_demo ? 0 : r.pending), 0)} money hint="Waiting on the network" />
        <Kpi label="Partners owed" value={owed.filter((r: any) => !r.is_demo && r.owed > 0).length} />
        <Kpi label="Paid, last 30 days" value={history.filter((h: any) => Date.now() - new Date(h.paid_at).getTime() < 30 * 86400_000).reduce((a: number, h: any) => a + h.amount_cents, 0)} money hint={`${history.length} payouts on record`} />
      </section>
      <div className="card">
        {owed.length ? <TableWrap><table className="table"><thead><tr><th>Partner</th><th>Payout setup</th><th className="text-right">Pending</th><th className="text-right">Approved, owed</th><th>Mark paid</th></tr></thead>
          <tbody>{owed.map((r: any) => <tr key={r.id}><td><div className="flex items-center gap-3"><Avatar name={r.display_name} partnerId={r.id} size={32} /><div>{r.display_name}{r.is_demo && <span className="text-xs text-muted"> · demo</span>}<div className="text-xs text-muted">{r.email}</div></div></div></td><td className="text-xs">{r.payout_status ?? 'not started'}</td><td className="num text-right">{fmt(r.pending)}</td><td className="num text-right font-semibold">{fmt(r.owed)}</td>
            <td>{r.owed > 0 && <form action={markPaid} className="flex gap-2"><input type="hidden" name="partner_id" value={r.id} /><input name="reference" className="input !min-h-[34px] w-40 text-sm" placeholder="Transfer ref" /><button className="btn-dark btn-sm">Paid {fmt(r.owed)}</button></form>}</td></tr>)}</tbody></table></TableWrap>
          : <EmptyState icon="payouts" title="Nothing owed right now" body="Approved, unpaid earnings appear here once conversions post." />}
      </div>
      <div className="card mt-6"><div className="label mb-2">History</div>
        {history.length ? <TableWrap><table className="table"><thead><tr><th>Date</th><th>Partner</th><th>Reference</th><th className="text-right">Amount</th></tr></thead>
          <tbody>{history.map((h: any) => <tr key={h.id}><td className="text-xs">{new Date(h.paid_at).toLocaleString('en-US')}</td><td>{h.display_name}</td><td className="text-xs">{h.reference}</td><td className="num text-right">{fmt(h.amount_cents)}</td></tr>)}</tbody></table></TableWrap> : <p className="text-sm text-muted">No payouts yet.</p>}
      </div>
    </>
  );
}
