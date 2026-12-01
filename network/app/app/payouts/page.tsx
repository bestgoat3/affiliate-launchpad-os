import { requirePartner } from '@/lib/auth';
import { asPartner } from '@/lib/db';
import { fmt } from '@/lib/money';
import { Header, Panel, Kpi, EmptyState } from '@/components/partner/Kit';
import { IconCalendar, IconCheck, IconClock, IconWallet } from '@/components/partner/Icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payouts' };
const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'bg-peach/70 text-[#5f3200]' },
  approved: { label: 'Approved', cls: 'bg-iris/55 text-[#2c1385]' },
  paid: { label: 'Paid', cls: 'bg-aqua/70 text-[#06463a]' },
  reversed: { label: 'Reversed', cls: 'bg-[#fde2df] text-bad' },
};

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
      <Header eyebrow="Payouts" title="Every dollar," pop="accounted for." sub="Each conversion moves from pending to approved once the advertiser confirms it, then gets paid on the next payout date." />

      <section className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Pending approval" value={fmt(sums.pending)} hint="Waiting on the advertiser" icon={<IconClock size={16} />} tone="peach" />
        <Kpi label="Next payout" value={fmt(Math.max(0, sums.owed))} hint="Approved and ready" icon={<IconWallet size={16} />} />
        <Kpi label="Paid to date" value={fmt(sums.paid)} hint="In your account" icon={<IconCheck size={16} />} tone="aqua" />
      </section>

      <ol className="mt-4 grid gap-2 rounded-[20px] border border-line/[.07] bg-card/50 p-4 text-sm sm:grid-cols-3 sm:p-5" aria-label="How payouts work">
        {[['1', 'Conversion', 'Someone signs up through your link. It shows here as pending.'], ['2', 'Approval', 'The advertiser confirms it. It moves to approved.'], ['3', 'Payout', 'Approved earnings are paid on the next payout date.']].map(([n, t, b]) => (
          <li key={n} className="flex gap-3"><span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-pearl">{n}</span><div><div className="font-semibold">{t}</div><div className="text-xs text-muted">{b}</div></div></li>
        ))}
      </ol>

      <section className="mt-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Panel title="Conversions" aside={`${rows.length} shown`} className="overflow-x-auto">
          {rows.length ? (
            <table className="table">
              <thead><tr><th>Date</th><th>Offer</th><th>Type</th><th>Status</th><th className="text-right">Net</th></tr></thead>
              <tbody>{rows.map((r: any) => {
                const st = STATUS[r.status] ?? STATUS.pending;
                return (
                  <tr key={r.id} className="transition-colors hover:bg-line/[.03]">
                    <td className="num whitespace-nowrap text-muted">{new Date(r.occurred_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td>
                    <td className="font-medium">{r.offer ?? '—'}</td>
                    <td className="text-muted">{r.kind === 'commission' ? 'Conversion' : r.kind === 'reversal' ? 'Reversal' : 'Adjustment'}</td>
                    <td><span className={`chip border-transparent ${st.cls}`}>{st.label}</span></td>
                    <td className={`num text-right font-semibold ${r.net_cents < 0 ? 'text-bad' : ''}`}>{fmt(r.net_cents)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          ) : <EmptyState icon={<IconWallet size={20} />} title="No conversions yet" body="When someone signs up through your link, it appears here as pending." />}
        </Panel>
        <Panel title="Payout history">
          {payouts.length ? (
            <ul className="space-y-2">
              {payouts.map((p: any) => (
                <li key={p.id} className="flex items-center gap-3 rounded-[12px] bg-line/[.03] px-3 py-2.5">
                  <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-aqua/70 text-[#06463a]"><IconCheck size={16} /></span>
                  <span className="flex-1 text-sm">{new Date(p.paid_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}</span>
                  <span className="num font-semibold">{fmt(p.amount_cents)}</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={<IconCalendar size={20} />} title="No payouts yet" body="Your first payout shows here with its date and amount." />}
        </Panel>
      </section>
    </>
  );
}
