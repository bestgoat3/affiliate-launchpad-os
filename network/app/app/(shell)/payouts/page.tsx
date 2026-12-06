import Link from '@/components/AppLink';
import { requirePartner } from '@/lib/auth';
import { asPartner, one } from '@/lib/db';
import { fmt } from '@/lib/money';
import { nextPayoutDate, fmtDate } from '@/lib/backup';
import { Header, Panel } from '@/components/partner/Kit';
import CountUp from '@/components/partner/CountUp';
import { IconCheck, IconClock, IconWallet } from '@/components/partner/Icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payouts' };
const STATUS: Record<string, { label: string; cls: string; dot: string }> = {
  pending: { label: 'Pending', cls: 'bg-peach/70 text-[#5f3200]', dot: 'bg-[#e08a3c]' },
  approved: { label: 'Approved', cls: 'bg-iris/55 text-[#2c1385]', dot: 'bg-uv' },
  paid: { label: 'Paid', cls: 'bg-aqua/70 text-[#06463a]', dot: 'bg-[#1f9e83]' },
  reversed: { label: 'Reversed', cls: 'bg-[#fde2df] text-bad', dot: 'bg-bad' },
};
const SHOW = 20;
const KIND: Record<string, string> = { commission: 'Conversion', reversal: 'Reversal', adjustment: 'Adjustment' };
/** Network day-sync corrections are money-only commission rows, never conversions.
 *  ledger has no sync_adj column yet (and app_partner cannot read conversions.dedupe_key); once db/schema.sql
 *  adds and grants one, select l.sync_adj in the query below and this label turns on. */
const kindLabel = (r: any) => (r.sync_adj ? 'Network correction' : KIND[r.kind] ?? r.kind);


function Illustration({ kind }: { kind: 'conversions' | 'payouts' }) {
  return (
    <svg width="132" height="88" viewBox="0 0 132 88" fill="none" aria-hidden className="mx-auto">
      <defs>
        <linearGradient id={`g-${kind}`} x1="0" y1="0" x2="132" y2="88" gradientUnits="userSpaceOnUse"><stop stopColor="#C9B8FF" /><stop offset="1" stopColor="#B8F0E6" /></linearGradient>
      </defs>
      <rect x="10" y="14" width="112" height="64" rx="16" fill={`url(#g-${kind})`} opacity=".45" />
      <rect x="22" y="6" width="88" height="60" rx="14" fill="#fff" stroke="#0E0B1A" strokeOpacity=".08" />
      {kind === 'conversions' ? (
        <>
          <path d="M34 50 L50 38 L62 44 L80 26 L98 30" stroke="#5B2EFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="98" cy="30" r="4.5" fill="#5B2EFF" /><circle cx="98" cy="30" r="9" stroke="#5B2EFF" strokeOpacity=".25" strokeWidth="2" />
        </>
      ) : (
        <>
          <rect x="34" y="20" width="64" height="8" rx="4" fill="#0E0B1A" opacity=".08" />
          <rect x="34" y="34" width="44" height="8" rx="4" fill="#0E0B1A" opacity=".08" />
          <circle cx="92" cy="46" r="10" fill="#B8F0E6" /><path d="m87.5 46 3 3 6-6" stroke="#06463a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

function Empty({ kind, title, body }: { kind: 'conversions' | 'payouts'; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center rounded-[20px] bg-gradient-to-b from-iris/15 to-transparent px-6 py-9 text-center">
      <Illustration kind={kind} />
      <div className="mt-4 text-[17px] font-semibold tracking-tight">{title}</div>
      <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Link href="/app/links" className="btn-primary btn-sm">Get your links</Link>
        <Link href="/app/offers" className="btn-ghost btn-sm">Browse offers</Link>
      </div>
    </div>
  );
}

export default async function Payouts() {
  const { partner } = await requirePartner();
  // Dates in the report timezone (the server runs in UTC, which shows late-evening rows as the next day).
  const tz = (await one<{ tz: string }>(`select report_tz() tz`))?.tz ?? 'America/Los_Angeles';
  const { rows, payouts, sums } = await asPartner(partner.id, async (t) => ({
    rows: await t.query(`select l.id, l.kind, l.net_cents, l.status, l.occurred_at, o.name offer from ledger l left join partner_offer_catalog() o on o.id=l.offer_id order by l.occurred_at desc limit 200`),
    payouts: await t.query(`select id, amount_cents, reference, paid_at from payouts order by paid_at desc`),
    sums: (await t.query(`select coalesce(sum(net_cents) filter (where status='pending'),0)::int pending,
        count(*) filter (where status='pending' and kind='commission' and not sync_adj)::int pending_n,
        coalesce(sum(net_cents) filter (where status='approved' and payout_id is null),0)::int owed,
        count(*) filter (where status='approved' and payout_id is null and kind='commission' and not sync_adj)::int owed_n,
        coalesce(sum(net_cents) filter (where status='paid'),0)::int paid,
        count(*) filter (where status='paid' and kind='commission' and not sync_adj)::int paid_n from ledger`))[0],
  }));
  // Net 30: earnings of month M are paid on the 30th of month M+1 (last day of a shorter month).
  const next = fmtDate(nextPayoutDate()).replace(/, \d{4}$/, '');
  const stages = [
    { key: 'pending', label: 'Pending', sub: 'Waiting on the advertiser', cents: sums.pending, n: sums.pending_n, icon: <IconClock size={16} /> },
    { key: 'approved', label: 'Approved', sub: 'Ready for the next payout', cents: Math.max(0, sums.owed), n: sums.owed_n, icon: <IconWallet size={16} /> },
    { key: 'paid', label: 'Paid', sub: 'In your account', cents: sums.paid, n: sums.paid_n, icon: <IconCheck size={16} /> },
  ];

  return (
    <>
      <Header eyebrow="Payouts" title="Every dollar," pop="accounted for." sub="Clicks show up live. Earnings post the next morning, matched to the network's report, then move from pending to approved to paid." />

      <section className="relative overflow-hidden rounded-[28px] bg-ink p-6 text-pearl sm:p-8">
        <span aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-uv/45 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-28 left-10 h-64 w-64 rounded-full bg-aqua/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-iris">Next payout</div>
            <div className="mt-2 text-[44px] font-semibold leading-none tracking-[-0.04em] sm:text-[56px]"><CountUp value={Math.max(0, sums.owed)} money className="num" /></div>
            <div className="mt-2 text-sm text-pearl/70">{next} · paid on the 30th of the month after it&apos;s approved (net 30)</div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm sm:w-72">
            <div className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10"><div className="text-pearl/60">Pending</div><div className="num mt-1 text-lg font-semibold"><CountUp value={sums.pending} money /></div></div>
            <div className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10"><div className="text-pearl/60">Paid to date</div><div className="num mt-1 text-lg font-semibold"><CountUp value={sums.paid} money /></div></div>
          </div>
        </div>
      </section>

      <ol aria-label="Where your earnings are" className="relative mt-4 grid gap-3 sm:grid-cols-3">
        {stages.map((s, i) => {
          const st = STATUS[s.key];
          return (
            <li key={s.key} className="card relative flex items-center gap-3 p-4">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${st.cls}`}>{s.icon}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm font-semibold">{s.label}<span className="num rounded-full bg-line/[.06] px-2 py-0.5 text-[11px] font-medium text-muted">{s.n}</span></div>
                <div className="truncate text-xs text-muted">{s.sub}</div>
              </div>
              <div className="num text-right text-lg font-semibold"><CountUp value={s.cents} money /></div>
              {i < stages.length - 1 && <span aria-hidden className="absolute -right-2 top-1/2 hidden h-px w-4 bg-line/20 sm:block" />}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 flex items-center gap-2 text-xs text-muted"><span className="h-1.5 w-1.5 rounded-full bg-uv" aria-hidden />Today&apos;s earnings post tomorrow morning, matched to the network&apos;s report to the cent.</p>

      <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
        <Panel title="Conversions" aside={rows.length ? `${rows.length} shown` : undefined}>
          {rows.length ? (
            <>
              <ul className="divide-y divide-line/[.07] sm:hidden">
                {rows.slice(0, SHOW).map((r: any) => {
                  const st = STATUS[r.status] ?? STATUS.pending;
                  return (
                    <li key={r.id} className="flex items-center gap-3 py-3">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${st.dot}`} aria-hidden />
                      <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{r.offer ?? 'Offer no longer listed'}</div><div className="text-xs text-muted">{new Date(r.occurred_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: tz })} · {kindLabel(r)} · {st.label}</div></div>
                      <div className={`num text-right font-semibold ${r.net_cents < 0 ? 'text-bad' : ''}`}>{fmt(r.net_cents)}</div>
                    </li>
                  );
                })}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="table">
                  <thead><tr><th>Date</th><th>Offer</th><th>Type</th><th>Status</th><th className="text-right">You earn</th></tr></thead>
                  <tbody>{rows.slice(0, SHOW).map((r: any) => {
                    const st = STATUS[r.status] ?? STATUS.pending;
                    return (
                      <tr key={r.id} className="transition-colors hover:bg-line/[.03]">
                        <td className="num whitespace-nowrap text-muted">{new Date(r.occurred_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: tz })}</td>
                        <td className="font-medium">{r.offer ?? 'Offer no longer listed'}</td>
                        <td className="text-muted">{kindLabel(r)}</td>
                        <td><span className={`chip border-transparent ${st.cls}`}>{st.label}</span></td>
                        <td className={`num text-right font-semibold ${r.net_cents < 0 ? 'text-bad' : ''}`}>{fmt(r.net_cents)}</td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
              {rows.length > SHOW && (
                <details className="mt-2 border-t border-line/[.07] pt-2">
                  <summary className="cursor-pointer list-none py-2 text-center text-sm font-medium text-uv">Show all {rows.length}</summary>
                  <ul className="divide-y divide-line/[.07]">
                    {rows.slice(SHOW).map((r: any) => {
                      const st = STATUS[r.status] ?? STATUS.pending;
                      return (
                        <li key={r.id} className="flex items-center gap-3 py-2.5">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${st.dot}`} aria-hidden />
                          <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{r.offer ?? 'Offer no longer listed'}</div><div className="text-xs text-muted">{new Date(r.occurred_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: tz })} · {kindLabel(r)} · {st.label}</div></div>
                          <div className={`num text-right font-semibold ${r.net_cents < 0 ? 'text-bad' : ''}`}>{fmt(r.net_cents)}</div>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}
            </>
          ) : <Empty kind="conversions" title="Your first conversion is one post away" body="When someone signs up through your link it shows here the next morning as pending, then approved once the advertiser confirms it." />}
        </Panel>
        <Panel title="Payout history">
          {payouts.length ? (
            <ol className="relative space-y-3 border-l border-line/10 pl-5">
              {payouts.map((p: any) => (
                <li key={p.id} className="relative">
                  <span aria-hidden className="absolute -left-[27px] top-1.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-aqua ring-4 ring-pearl dark:ring-ink" />
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium">{new Date(p.paid_at).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: tz })}</span>
                    <span className="num font-semibold">{fmt(p.amount_cents)}</span>
                  </div>
                  {p.reference && <div className="truncate text-xs text-muted">Ref {p.reference}</div>}
                </li>
              ))}
            </ol>
          ) : <Empty kind="payouts" title="No payouts yet" body={`Approved earnings are paid on the 30th of the month after they're approved (net 30). Your first payout will show here with its date and amount. Next payout date: ${next}.`} />}
        </Panel>
      </section>
    </>
  );
}
