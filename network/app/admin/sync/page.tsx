import { q } from '@/lib/db';
import { syncHealth } from '@/lib/admin-data';
import { appUrl } from '@/lib/settings';
import { Pill, Field } from '@/components/ui';
import { AdminHead, EmptyState, Kpi, TableWrap, Avatar, Banner } from '@/components/admin/kit';
import { Icon } from '@/components/admin/icons';
import CopyButton from '@/components/CopyButton';
import { fmt } from '@/lib/money';
import { abmDays } from '@/lib/abm-sync';
import { importCsv, manualConversion, runReconcile, resolveFlag, assignUnattributed, approveAllPending, clearFlag, confirmFlag } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sync health' };

export default async function Sync({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const [h, runs, flags, recons, partners, offers, unattributed, days] = await Promise.all([
    syncHealth(), q(`select * from sync_runs order by started_at desc limit 25`), q(`select f.*, p.display_name from fraud_flags f left join partners p on p.id=f.partner_id where f.status='open' and f.kind <> 'unattributed' order by f.created_at desc limit 50`),
    q(`select * from reconciliations order by created_at desc limit 10`), q(`select id, display_name from partners where status <> 'removed' order by is_demo, display_name`), q(`select id, name from offers order by sort`),
    q(`select c.id, c.gross_cents, c.occurred_at, c.raw from conversions c where c.partner_id is null and c.dedupe_key not like 'net:abm-day:%' order by c.occurred_at desc limit 50`),
    abmDays(14),
  ]);
  const lastDay: any = days[0];
  const template = `${appUrl()}/api/postback?token=YOUR_POSTBACK_TOKEN&click_id={s1}&partner={s2}&sub={s3}&txid={transaction_id}&amount={amount}&event_time={event_time}&cu={content_unit_name}`;
  const imp = sp.import ? JSON.parse(sp.import) : null;
  return (
    <>
      <AdminHead title="Sync health" sub={`Last conversion sync: ${h?.last_sync ? new Date(h.last_sync).toLocaleString('en-US') : 'never'} · ${h?.failed_7d ?? 0} failed jobs (7d) · ${h?.open_flags ?? 0} open flags`} />
      {imp && <div className="card mb-4 text-sm"><b>CSV import ({imp.mode}):</b> {imp.rows} rows · {imp.created} created · {imp.updated} updated · {imp.matched ?? 0} days matched · {imp.mismatches ?? 0} days with gaps · {imp.partnerGaps ?? 0} partner gaps · {fmt(imp.unattributedCents ?? 0)} without S1{imp.errors?.length ? <div className="mt-1 text-bad">{imp.errors.join(' · ')}</div> : null}</div>}
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={`col-span-2 flex items-center gap-4 rounded-xl2 border p-5 shadow-glass backdrop-blur-xl ${!lastDay ? 'border-white/70 bg-card/60' : lastDay.matched ? 'border-aqua bg-aqua/40' : 'border-[#f6c7c1] bg-[#fde2df]/80'}`}>
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${!lastDay ? 'bg-line/5 text-muted' : lastDay.matched ? 'bg-good text-white' : 'bg-bad text-white'}`}><Icon name={!lastDay ? 'clock' : lastDay.matched ? 'check' : 'alert'} size={24} /></span>
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">Latest day vs AdsByMoney</div>
            <div className="text-[22px] font-semibold tracking-tight">{!lastDay ? 'Waiting for the first sync' : lastDay.matched ? 'Matched to the cent' : `Gap of ${fmt(lastDay.theirs_gross_cents - lastDay.ours_gross_cents)}`}</div>
            <div className="text-[12.5px] text-muted">{lastDay ? `${lastDay.day} · ${fmt(lastDay.theirs_gross_cents)} reported · ${fmt(lastDay.ours_gross_cents)} ours` : 'The daily sync posts each morning; or import a SubID CSV below.'}</div>
          </div>
        </div>
        <Kpi label="Days matched (14d)" value={`${days.filter((d: any) => d.matched).length}/${days.length}`} hint="Exact-to-the-cent days" />
        <Kpi label="Open flags" value={h?.open_flags ?? 0} hint={`${h?.failed_7d ?? 0} failed jobs in 7 days`} />
      </section>
      <div className="card mb-6 overflow-x-auto">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="label">Daily match with AdsByMoney</div>
          <span className="text-xs text-muted">{lastDay ? `Last synced ${new Date(lastDay.created_at).toLocaleString('en-US')}` : 'No daily sync yet. The Mac sync posts each morning; or import a SubID CSV below.'}</span>
        </div>
        <p className="mt-1 text-sm text-muted">Clicks are live. Revenue posts the next day and is set to equal the AdsByMoney SubID report to the cent: by click (S1), by creator (S2), and house traffic.</p>
        {days.length > 0 && <table className="table mt-3 text-sm"><thead><tr><th>Day</th><th className="num">AdsByMoney</th><th className="num">Ours</th><th className="num">Clicks</th><th>Status</th></tr></thead><tbody>
          {days.map((d: any) => <tr key={d.day}><td>{d.day}</td><td className="num">{fmt(d.theirs_gross_cents)}</td><td className="num">{fmt(d.ours_gross_cents)}</td><td className="num">{d.theirs_clicks ?? '—'}</td>
            <td>{d.matched ? <Pill tone="good">Matched to the cent</Pill> : <Pill tone="bad">Gap {fmt(d.theirs_gross_cents - d.ours_gross_cents)}</Pill>}</td></tr>)}
        </tbody></table>}
      </div>
      {sp.approved && <Banner tone="good">Approved {sp.approved} conversions.</Banner>}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3">
          <div className="label">Setup: AdsByMoney postback</div>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>In AdsByMoney open <b>More → Event Postbacks → New Postback Config</b>.</li>
            <li>Scope <b>Global</b>, event type <b>Payable Event</b>, method GET.</li>
            <li>Paste the template below, with your real POSTBACK_TOKEN.</li>
            <li>Every partner link already sends s1 = click ID, s2 = partner, s3 = sub-link.</li>
          </ol>
          <div className="flex items-start gap-2 rounded-xl border border-line/10 bg-card/70 p-3"><code className="min-w-0 flex-1 break-all text-xs">{template}</code><CopyButton text={template} /></div>
          <p className="text-xs text-muted">AdsByMoney has no status macro and can post the same transaction several times; the amount is treated as the latest total. New conversions arrive as pending; approve them when the monthly invoice confirms.</p>
        </div>
        <form action={importCsv} className="card space-y-3">
          <div className="label">Import AdsByMoney report (CSV)</div>
          <p className="text-sm text-muted">Export with the SubID dimension (columns S1, S2, S3, Earnings). Each day is matched to the cent: by S1 (click ID), S2 (creator), and house traffic.</p>
          <input type="file" name="file" accept=".csv,text/csv" className="text-sm" />
          <Field label="Report date (if the CSV has no Date column)"><input type="date" name="report_date" className="input" /></Field>
          <button className="btn-dark btn-sm">Import</button>
        </form>
        <form action={approveAllPending} className="card space-y-3">
          <div className="label">Approve pending conversions</div>
          <p className="text-sm text-muted">When an AdsByMoney invoice is confirmed, approve every pending conversion before a date so partners can be paid.</p>
          <div className="flex gap-2"><input type="date" name="before" className="input" required aria-label="Before date" /><button className="btn-dark btn-sm">Approve</button></div>
        </form>
        <form action={runReconcile} className="card space-y-3">
          <div className="label">Reconcile with AdsByMoney totals</div>
          <div className="grid grid-cols-2 gap-2"><Field label="From"><input type="date" name="from" className="input" required /></Field><Field label="To"><input type="date" name="to" className="input" required /></Field>
            <Field label="Their conversions"><input name="theirs_conversions" className="input" inputMode="numeric" required /></Field><Field label="Their earnings ($)"><input name="theirs_gross" className="input" required /></Field></div>
          <button className="btn-dark btn-sm">Compare</button>
          {recons.length > 0 && <table className="table text-xs"><tbody>{recons.map((r: any) => { const ok = r.ours_conversions === r.theirs_conversions && r.ours_gross_cents === r.theirs_gross_cents; return <tr key={r.id}><td>{String(r.period_start).slice(0, 10)} → {String(r.period_end).slice(0, 10)}</td><td>us {r.ours_conversions} / {fmt(r.ours_gross_cents)}</td><td>them {r.theirs_conversions} / {fmt(r.theirs_gross_cents)}</td><td><Pill tone={ok ? 'good' : 'bad'}>{ok ? 'match' : 'gap'}</Pill></td></tr>; })}</tbody></table>}
        </form>
        <form action={manualConversion} className="card space-y-3 lg:col-span-2">
          <div className="label">Add a conversion manually</div>
          <div className="grid gap-2 sm:grid-cols-6">
            <select name="partner_id" className="input sm:col-span-2" aria-label="Partner">{partners.map((p: any) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select>
            <select name="offer_id" className="input sm:col-span-2" aria-label="Offer">{offers.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
            <input name="gross" className="input" placeholder="Gross $" required aria-label="Gross" />
            <select name="status" className="input" aria-label="Status"><option>pending</option><option>approved</option></select>
            <input name="txid" className="input sm:col-span-2" placeholder="AdsByMoney transaction ID (optional)" />
            <input name="note" className="input sm:col-span-3" placeholder="Note" /><button className="btn-dark btn-sm">Add</button>
          </div>
        </form>
      </div>

      <div className="card mt-6 overflow-x-auto"><div className="label mb-2">Unattributed conversions</div>
        {unattributed.length ? <table className="table"><tbody>{unattributed.map((u: any) => <tr key={u.id}><td className="text-xs">{new Date(u.occurred_at).toLocaleDateString('en-US')}</td><td className="num">{fmt(u.gross_cents)}</td><td className="max-w-xs truncate text-xs text-muted">{JSON.stringify(u.raw).slice(0, 120)}</td>
          <td><form action={assignUnattributed} className="flex gap-1"><input type="hidden" name="conversion_id" value={u.id} /><select name="partner_id" className="input !min-h-[32px] text-xs">{partners.map((p: any) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select><select name="offer_id" className="input !min-h-[32px] text-xs">{offers.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}</select><button className="btn-ghost btn-sm">Assign</button></form></td></tr>)}</tbody></table>
          : <p className="text-sm text-muted">None. Every conversion is matched to a partner.</p>}
      </div>

      <div className="card mt-6 overflow-x-auto"><div className="label mb-2">Fraud and quality queue</div>
        {flags.length ? <table className="table"><tbody>{flags.map((f: any) => <tr key={f.id}><td><Pill tone="bad">{f.kind.replace('_', ' ')}</Pill></td><td>{f.display_name ?? '—'}</td><td className="text-sm text-muted">{f.detail}</td><td className="text-xs">{new Date(f.created_at).toLocaleString('en-US')}</td>
          <td><form action={resolveFlag} className="flex items-center gap-1"><input type="hidden" name="id" value={f.id} /><button formAction={clearFlag} className="btn-ghost btn-sm">Clear</button><label className="flex items-center gap-1 text-xs"><input type="checkbox" name="pause" className="accent-[#B42318]" />pause</label><button formAction={confirmFlag} className="btn-ghost btn-sm text-bad">Confirm</button></form></td></tr>)}</tbody></table>
          : <EmptyState title="Queue is clear" />}
      </div>

      <div className="card mt-6 overflow-x-auto"><div className="label mb-2">Recent jobs</div>
        <table className="table text-sm"><tbody>{runs.map((r: any) => <tr key={r.id}><td>{r.kind}</td><td><Pill tone={r.status === 'ok' ? 'good' : r.status === 'failed' ? 'bad' : 'warn'}>{r.status}</Pill></td><td className="text-xs">{new Date(r.started_at).toLocaleString('en-US')}</td><td className="max-w-md truncate text-xs text-muted">{JSON.stringify(r.detail).slice(0, 140)}</td></tr>)}</tbody></table>
      </div>
    </>
  );
}
