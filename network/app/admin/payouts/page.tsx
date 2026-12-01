import { q } from '@/lib/db';
import { PageHead, Empty } from '@/components/ui';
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
      <PageHead title="Payouts" sub="Pay partners from your payments provider, then mark them paid here. Only approved, unpaid earnings are included." right={<a href="/admin/payouts/export" className="btn-ghost btn-sm">Export owed (CSV)</a>} />
      {sp.paid && <p className="mb-4 rounded-xl bg-aqua/50 px-4 py-2 text-sm">Marked paid: {fmt(Number(sp.paid))}.</p>}
      {sp.nothing && <p className="mb-4 rounded-xl bg-peach/60 px-4 py-2 text-sm">Nothing approved to pay for that partner.</p>}
      <div className="card overflow-x-auto">
        {owed.length ? <table className="table"><thead><tr><th>Partner</th><th>Payout setup</th><th className="text-right">Pending</th><th className="text-right">Approved, owed</th><th>Mark paid</th></tr></thead>
          <tbody>{owed.map((r: any) => <tr key={r.id}><td>{r.display_name}{r.is_demo && <span className="text-xs text-muted"> · demo</span>}<div className="text-xs text-muted">{r.email}</div></td><td className="text-xs">{r.payout_status ?? 'not started'}</td><td className="num text-right">{fmt(r.pending)}</td><td className="num text-right font-semibold">{fmt(r.owed)}</td>
            <td>{r.owed > 0 && <form action={markPaid} className="flex gap-2"><input type="hidden" name="partner_id" value={r.id} /><input name="reference" className="input !min-h-[34px] w-40 text-sm" placeholder="Transfer ref" /><button className="btn-dark btn-sm">Paid {fmt(r.owed)}</button></form>}</td></tr>)}</tbody></table>
          : <Empty title="Nothing owed right now" />}
      </div>
      <div className="card mt-6 overflow-x-auto"><div className="label mb-2">History</div>
        {history.length ? <table className="table"><thead><tr><th>Date</th><th>Partner</th><th>Reference</th><th className="text-right">Amount</th></tr></thead>
          <tbody>{history.map((h: any) => <tr key={h.id}><td className="text-xs">{new Date(h.paid_at).toLocaleString('en-US')}</td><td>{h.display_name}</td><td className="text-xs">{h.reference}</td><td className="num text-right">{fmt(h.amount_cents)}</td></tr>)}</tbody></table> : <p className="text-sm text-muted">No payouts yet.</p>}
      </div>
    </>
  );
}
