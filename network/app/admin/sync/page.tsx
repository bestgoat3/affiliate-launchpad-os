import { q } from '@/lib/db';
import { syncHealth } from '@/lib/admin-data';
import { appUrl } from '@/lib/settings';
import { Pill } from '@/components/ui';
import { AdminHead, EmptyState, Kpi, TableWrap, Avatar, Banner } from '@/components/admin/kit';
import { Icon } from '@/components/admin/icons';
import CopyButton from '@/components/CopyButton';
import { fmt } from '@/lib/money';
import { abmDays } from '@/lib/abm-sync';
import { manualConversion, resolveFlag, assignUnattributed, clearFlag, confirmFlag } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sync health' };

export default async function Sync({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const [h, runs, flags, partners, offers, unattributed, days, failedRuns] = await Promise.all([
    syncHealth(), q(`select * from sync_runs order by started_at desc limit 25`), q(`select f.*, p.display_name from fraud_flags f left join partners p on p.id=f.partner_id where f.status='open' and f.kind <> 'unattributed' order by f.created_at desc limit 50`),
    q(`select id, display_name from partners where status <> 'removed' order by is_demo, display_name`), q(`select id, name from offers order by sort`),
    q(`select c.id, c.gross_cents, c.occurred_at, c.raw from conversions c where c.partner_id is null and c.dedupe_key not like 'net:abm-day:%' order by c.occurred_at desc limit 50`),
    abmDays(14),
    q(`select * from sync_runs where status='failed' and started_at > now() - interval '7 days' order by started_at desc limit 50`),
  ]);
  const lastDay: any = days[0];
  // The fraud queue below hides unattributed flags (they live under Advanced), so count the same set here.
  const openFlags = Math.max(0, (h?.open_flags ?? 0) - (h?.unattributed ?? 0));
  const template = `${appUrl()}/api/postback?token=YOUR_POSTBACK_TOKEN&click_id={s1}&partner={s2}&sub={s3}&txid={transaction_id}&amount={amount}&event_time={event_time}&cu={content_unit_name}`;
  return (
    <>
      <AdminHead title="Sync health" sub={`Last conversion sync: ${h?.last_sync ? new Date(h.last_sync).toLocaleString('en-US') : 'never'} · ${h?.failed_7d ?? 0} failed jobs (7d) · ${openFlags} open flags`} />
      {sp.error === 'money' && <Banner tone="bad">That dollar amount is not valid. Use a number like 12.34.</Banner>}
      {sp.manual && <Banner tone="good">Conversion added.</Banner>}
      {sp.assigned && <Banner tone="good">Conversion assigned to the partner.</Banner>}
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={`col-span-2 flex items-center gap-4 rounded-xl2 border p-5 shadow-glass backdrop-blur-xl ${!lastDay ? 'border-white/70 bg-card/60' : lastDay.matched ? 'border-aqua bg-aqua/40' : 'border-[#f6c7c1] bg-[#fde2df]/80'}`}>
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${!lastDay ? 'bg-line/5 text-muted' : lastDay.matched ? 'bg-good text-white' : 'bg-bad text-white'}`}><Icon name={!lastDay ? 'clock' : lastDay.matched ? 'check' : 'alert'} size={24} /></span>
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">Latest day vs AdsByMoney</div>
            <div className="text-[22px] font-semibold tracking-tight">{!lastDay ? 'Waiting for the first sync' : lastDay.matched ? 'Matched to the cent' : `Gap of ${fmt(lastDay.theirs_gross_cents - lastDay.ours_gross_cents)}`}</div>
            <div className="text-[12.5px] text-muted">{lastDay ? `${lastDay.day} · ${fmt(lastDay.theirs_gross_cents)} reported · ${fmt(lastDay.ours_gross_cents)} ours` : 'The daily sync runs automatically each morning.'}</div>
          </div>
        </div>
        <Kpi label="Days matched (14d)" value={`${days.filter((d: any) => d.matched).length}/${days.length}`} hint="Exact-to-the-cent days" />
        <Kpi label="Open flags" value={openFlags} hint={`${h?.failed_7d ?? 0} failed jobs in 7 days`} />
      </section>
      <div className="card mb-6 overflow-x-auto">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="label">Daily match with AdsByMoney</div>
          <span className="text-xs text-muted">{lastDay ? `Last synced ${new Date(lastDay.created_at).toLocaleString('en-US')}` : 'No daily sync yet. It runs automatically each morning.'}</span>
        </div>
        <p className="mt-1 text-sm text-muted">Clicks are live. Revenue posts the next day and is set to equal the AdsByMoney SubID report to the cent: by click (S1), by creator (S2), and house traffic. A matched day is approved automatically and paid Net-30, on the 30th of the following month.</p>
        {days.length > 0 && <table className="table mt-3 text-sm"><thead><tr><th>Day</th><th className="num">AdsByMoney</th><th className="num">Ours</th><th className="num">Clicks</th><th>Status</th></tr></thead><tbody>
          {days.map((d: any) => <tr key={d.day}><td className="whitespace-nowrap">{d.day}</td><td className="num">{fmt(d.theirs_gross_cents)}</td><td className="num">{fmt(d.ours_gross_cents)}</td><td className="num">{d.theirs_clicks ?? '—'}</td>
            <td>{d.matched ? <Pill tone="good">Matched to the cent</Pill> : <Pill tone="bad">Gap {fmt(d.theirs_gross_cents - d.ours_gross_cents)}</Pill>}</td></tr>)}
        </tbody></table>}
      </div>

      <div className="card overflow-x-auto"><div className="label">Fraud and quality queue</div>
        <p className="mb-2 mt-1 text-sm text-muted">Automatic: flags bot clicks, click spam and self-clicks. Clear means nothing suspicious.</p>
        {flags.length ? <table className="table"><tbody>{flags.map((f: any) => <tr key={f.id}><td><Pill tone="bad">{f.kind.replace('_', ' ')}</Pill></td><td>{f.display_name ?? '—'}</td><td className="text-sm text-muted">{f.detail}</td><td className="text-xs">{new Date(f.created_at).toLocaleString('en-US')}</td>
          <td><form action={resolveFlag} className="flex items-center gap-1"><input type="hidden" name="id" value={f.id} /><button formAction={clearFlag} className="btn-ghost btn-sm">Clear</button><label className="flex items-center gap-1 text-xs"><input type="checkbox" name="pause" className="accent-[#B42318]" />pause</label><button formAction={confirmFlag} className="btn-ghost btn-sm text-bad">Confirm</button></form></td></tr>)}</tbody></table>
          : <EmptyState title="Queue is clear" />}
      </div>

      <div id="failed" className="card mt-6 scroll-mt-24 overflow-x-auto"><div className="label mb-2">Failed jobs (7 days)</div>
        {failedRuns.length ? <table className="table text-sm"><tbody>{failedRuns.map((r: any) => <tr key={r.id}><td className="align-top">{r.kind}</td><td className="whitespace-nowrap align-top text-xs">{new Date(r.started_at).toLocaleString('en-US')}</td>
          <td className="min-w-[14rem] align-top"><pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all text-xs text-bad">{r.detail ? JSON.stringify(r.detail, null, 2) : 'No detail recorded.'}</pre></td></tr>)}</tbody></table>
          : <p className="text-sm text-muted">No failed jobs in the last 7 days.</p>}
      </div>

      <div className="card mt-6 overflow-x-auto"><div className="label mb-2">Recent jobs</div>
        <table className="table text-sm"><tbody>{runs.map((r: any) => <tr key={r.id}><td>{r.kind}</td><td><Pill tone={r.status === 'ok' ? 'good' : r.status === 'failed' ? 'bad' : 'warn'}>{r.status}</Pill></td><td className="text-xs">{new Date(r.started_at).toLocaleString('en-US')}</td><td className="max-w-md truncate text-xs text-muted">{JSON.stringify(r.detail).slice(0, 140)}</td></tr>)}</tbody></table>
      </div>

      <details open={!!(sp.error || sp.manual || sp.assigned)} className="card group mt-6 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex cursor-pointer list-none items-start justify-between gap-4 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-uv">
          <div className="min-w-0">
            <div className="text-[17px] font-semibold">Advanced (not needed day to day)</div>
            <p className="mt-0.5 text-sm text-muted">Postback setup, manual conversions and unattributed conversions{unattributed.length ? ` (${unattributed.length} waiting to be assigned)` : ''}.</p>
          </div>
          <span aria-hidden className="mt-1 shrink-0 text-muted transition-transform group-open:rotate-180">▾</span>
        </summary>
        <div className="mt-4 space-y-6 border-t border-line/10 pt-4">
          <div className="space-y-3">
            <div className="label">Setup: AdsByMoney postback</div>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
              <li>In AdsByMoney open <b>More → Event Postbacks → New Postback Config</b>.</li>
              <li>Scope <b>Global</b>, event type <b>Payable Event</b>, method GET.</li>
              <li>Paste the template below, with your real POSTBACK_TOKEN.</li>
              <li>Every partner link already sends s1 = click ID, s2 = partner, s3 = sub-link.</li>
            </ol>
            <div className="flex items-start gap-2 rounded-xl border border-line/10 bg-card/70 p-3"><code className="min-w-0 flex-1 break-all text-xs">{template}</code><CopyButton text={template} /></div>
            <p className="text-xs text-muted">AdsByMoney has no status macro and can post the same transaction several times; the amount is treated as the latest total. New conversions arrive as pending and are approved automatically once their day matches the daily sync.</p>
          </div>
          <form action={manualConversion} className="space-y-3">
            <div className="label">Add a conversion manually</div>
            <div className="grid gap-2 sm:grid-cols-6">
              <select name="partner_id" className="input sm:col-span-2" aria-label="Partner">{partners.map((p: any) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select>
              <select name="offer_id" className="input sm:col-span-2" aria-label="Offer">{offers.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
              <input name="gross" className="input" placeholder="Gross $" inputMode="decimal" required aria-label="Gross" />
              <select name="status" className="input" aria-label="Status"><option>pending</option><option>approved</option></select>
              <input name="txid" className="input sm:col-span-2" placeholder="AdsByMoney transaction ID (optional)" aria-label="Transaction ID" />
              <input name="note" className="input sm:col-span-3" placeholder="Note" aria-label="Note" /><button className="btn-dark btn-sm">Add</button>
            </div>
          </form>
          <div className="overflow-x-auto"><div className="label mb-2">Unattributed conversions</div>
            {unattributed.length ? <table className="table"><tbody>{unattributed.map((u: any) => <tr key={u.id}><td className="text-xs">{new Date(u.occurred_at).toLocaleDateString('en-US')}</td><td className="num">{fmt(u.gross_cents)}</td><td className="max-w-xs truncate text-xs text-muted">{JSON.stringify(u.raw).slice(0, 120)}</td>
              <td><form action={assignUnattributed} className="flex gap-1"><input type="hidden" name="conversion_id" value={u.id} /><select name="partner_id" className="input !min-h-[32px] text-xs" aria-label="Partner">{partners.map((p: any) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select><select name="offer_id" className="input !min-h-[32px] text-xs" aria-label="Offer">{offers.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}</select><button className="btn-ghost btn-sm">Assign</button></form></td></tr>)}</tbody></table>
              : <p className="text-sm text-muted">None. Every conversion is matched to a partner.</p>}
          </div>
        </div>
      </details>
    </>
  );
}
