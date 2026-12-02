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
import { requireAdmin, audit } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cleanupTestPostbacks, dismissFailedRun } from '@/lib/adminpolish-jobs';
import { recentClientErrors, dismissClientErrors } from '@/lib/client-errors';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sync health' };

/** Mark a failed job as looked at: it stays in the history but stops counting as a failure. */
async function dismissRun(fd: FormData) {
  'use server';
  const u = await requireAdmin();
  const id = String(fd.get('id') ?? '');
  if (await dismissFailedRun(id)) await audit(u, 'sync.dismiss_failed', id);
  revalidatePath('/admin/sync');
  revalidatePath('/admin');
  redirect('/admin/sync?dismissed=1#failed');
}

/** Hide one visitor glitch (or all of them) once looked at. */
async function dismissGlitch(fd: FormData) {
  'use server';
  const u = await requireAdmin();
  const id = String(fd.get('id') ?? '');
  await dismissClientErrors(id || undefined);
  await audit(u, 'sync.dismiss_glitch', id || 'all');
  revalidatePath('/admin/sync');
  redirect('/admin/sync#glitches');
}

const GLITCH_LABEL: Record<string, string> = { error: 'Script error', rejection: 'Unhandled promise', react: 'React render', cls: 'Layout jump', lcp: 'Slow load', 'self-healed': 'Self-healed', unrecovered: 'Error screen shown' };

const JOB_LABEL: Record<string, string> = {
  postback: 'Sale notice from AdsByMoney', abm_day_sync: 'Daily AdsByMoney sync', csv_import: 'Report upload',
  backup_manual: 'Backup (sent by hand)', cron_nightly: 'Nightly backup', cron_daily: 'Daily job', cron_hourly: 'Hourly job',
};
const jobLabel = (k: string) => JOB_LABEL[k] ?? k.replace(/_/g, ' ');
// Every time on this page is shown in Pacific time, like the Overview, so the two pages agree.
const pt = (d: string | Date) => new Date(d).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' PT';
// {"ok":false,"emailed":0} -> "ok no · emailed 0" (readable job details instead of raw data).
const readable = (d: any): string => d == null ? '' : typeof d !== 'object' ? String(d) : Object.entries(d).filter(([, v]) => v != null && v !== '')
  .map(([k, v]) => `${k.replace(/_/g, ' ')} ${typeof v === 'boolean' ? (v ? 'yes' : 'no') : typeof v === 'object' ? readable(v) : String(v)}`).join(' · ');
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const STATUS_LABEL: Record<string, string> = { ok: 'Done', failed: 'Failed', partial: 'Partly done', dismissed: 'Dismissed', skipped: 'Skipped', running: 'Running' };
const statusTone = (s: string) => (s === 'ok' ? 'good' : s === 'failed' ? 'bad' : s === 'dismissed' || s === 'skipped' ? 'neutral' : 'warn');

export default async function Sync({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  // Old "Test postback" pings from the network were saved as failed jobs: remove them before counting.
  await cleanupTestPostbacks().catch(() => 0);
  const [h, runs, flags, partners, offers, unattributed, days, failedRuns, glitches] = await Promise.all([
    syncHealth(), q(`select * from sync_runs order by started_at desc limit 25`), q(`select f.*, p.display_name from fraud_flags f left join partners p on p.id=f.partner_id where f.status='open' and f.kind <> 'unattributed' order by f.created_at desc limit 50`),
    q(`select id, display_name from partners where status <> 'removed' order by is_demo, display_name`), q(`select id, name from offers where redirect_to_offer_id is null order by sort, name`),
    q(`select c.id, c.gross_cents, c.occurred_at, c.raw from conversions c where c.partner_id is null and c.dedupe_key not like 'net:abm-day:%' order by c.occurred_at desc limit 50`),
    abmDays(400),
    q(`select * from sync_runs where status='failed' and started_at > now() - interval '7 days' order by started_at desc limit 50`),
    recentClientErrors(50).catch(() => []),
  ]);
  const lastDay: any = days[0];
  // Last 12 months, grouped by month (newest first); each month expands to its days.
  const yearAgo = new Date(Date.now() - 365 * 86400_000).toISOString().slice(0, 10);
  const yearDays = days.filter((d: any) => d.day > yearAgo);
  const months: { key: string; label: string; days: any[] }[] = [];
  for (const d of yearDays) {
    const key = String(d.day).slice(0, 7);
    let m = months.find((x) => x.key === key);
    if (!m) { m = { key, label: new Date(key + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }), days: [] }; months.push(m); }
    m.days.push(d);
  }
  const sum = (a: any[], k: string) => a.reduce((t, d) => t + Number(d[k] ?? 0), 0);
  // The fraud queue below hides unattributed flags (they live under Advanced), so count the same set here.
  const openFlags = Math.max(0, (h?.open_flags ?? 0) - (h?.unattributed ?? 0));
  const template = `${appUrl()}/api/postback?token=YOUR_POSTBACK_TOKEN&click_id={s1}&partner={s2}&sub={s3}&txid={transaction_id}&amount={amount}&event_time={event_time}&cu={content_unit_name}`;
  return (
    <>
      <AdminHead title="Sync health" sub={`Last conversion sync: ${h?.last_sync ? pt(h.last_sync) : 'never'} · ${plural(h?.failed_7d ?? 0, 'failed job')} this week · ${plural(openFlags, 'open flag')}`} />
      {sp.error === 'money' && <Banner tone="bad">That dollar amount is not valid. Use a number like 12.34.</Banner>}
      {sp.manual && <Banner tone="good">Conversion added.</Banner>}
      {sp.assigned && <Banner tone="good">Conversion assigned to the partner.</Banner>}
      {sp.dismissed && <Banner tone="good">Dismissed. It no longer counts as a failed job.</Banner>}
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={`col-span-2 flex items-center gap-4 rounded-xl2 border p-5 shadow-glass backdrop-blur-xl ${!lastDay ? 'border-white/70 bg-card/60' : lastDay.matched ? 'border-aqua bg-aqua/40' : 'border-[#f6c7c1] bg-[#fde2df]/80'}`}>
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${!lastDay ? 'bg-line/5 text-muted' : lastDay.matched ? 'bg-good text-white' : 'bg-bad text-white'}`}><Icon name={!lastDay ? 'clock' : lastDay.matched ? 'check' : 'alert'} size={24} /></span>
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">Latest day vs AdsByMoney</div>
            <div className="text-[22px] font-semibold tracking-tight">{!lastDay ? 'Waiting for the first sync' : lastDay.matched ? 'Matched to the cent' : `Gap of ${fmt(lastDay.theirs_gross_cents - lastDay.ours_gross_cents)}`}</div>
            <div className="text-[12.5px] text-muted">{lastDay ? `${lastDay.day} · ${fmt(lastDay.theirs_gross_cents)} reported · ${fmt(lastDay.ours_gross_cents)} ours` : 'The daily sync runs automatically each morning.'}</div>
          </div>
        </div>
        <Kpi label="Days matched (12 months)" value={`${yearDays.filter((d: any) => d.matched).length}/${yearDays.length}`} hint={`${fmt(sum(yearDays, 'theirs_gross_cents'))} matched to the cent`} />
        <Kpi label="Open flags" value={openFlags} hint={`${plural(h?.failed_7d ?? 0, 'failed job')} this week`} />
      </section>
      <div className="card mb-6 overflow-x-auto">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="label">Last 12 months vs AdsByMoney</div>
          <span className="text-xs text-muted">{lastDay ? `Last synced ${pt(lastDay.created_at)}` : 'No daily sync yet. It runs automatically each morning.'}</span>
        </div>
        <p className="mt-1 text-sm text-muted">Clicks are live. Revenue posts the next day and is matched to the AdsByMoney report to the cent: each sale goes to the click and creator that earned it, and anything else counts as your own (house) traffic. A matched day is approved automatically and paid on the 30th of the following month.</p>
        {months.length > 0 && <div className="mt-3 divide-y divide-line/10 rounded-xl border border-line/10">
          {months.map((m, i) => {
            const ok = m.days.filter((d: any) => d.matched).length;
            const theirs = sum(m.days, 'theirs_gross_cents'), ours = sum(m.days, 'ours_gross_cents');
            return <details key={m.key} open={i === 0} className="group">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                <span className="min-w-[9rem] font-semibold">{m.label}</span>
                <span className="num">{fmt(theirs)}</span>
                <span className="text-xs text-muted">{sum(m.days, 'theirs_clicks').toLocaleString('en-US')} clicks</span>
                <span className="ml-auto">{ok === m.days.length && theirs === ours ? <Pill tone="good">{ok}/{m.days.length} days matched</Pill> : <Pill tone="bad">{ok}/{m.days.length} matched · gap {fmt(theirs - ours)}</Pill>}</span>
              </summary>
              <div className="overflow-x-auto px-2 pb-3"><table className="table text-sm"><thead><tr><th>Day</th><th className="num">AdsByMoney</th><th className="num">Ours</th><th className="num">Clicks</th><th>Status</th></tr></thead><tbody>
                {m.days.map((d: any) => <tr key={d.day}><td className="whitespace-nowrap">{d.day}</td><td className="num">{fmt(d.theirs_gross_cents)}</td><td className="num">{fmt(d.ours_gross_cents)}</td><td className="num">{d.theirs_clicks ?? '—'}</td>
                  <td>{d.matched ? <Pill tone="good">Matched to the cent</Pill> : <Pill tone="bad">Gap {fmt(d.theirs_gross_cents - d.ours_gross_cents)}</Pill>}</td></tr>)}
              </tbody></table></div>
            </details>;
          })}
        </div>}
      </div>

      <div className="card overflow-x-auto"><div className="label">Fraud and quality queue</div>
        <p className="mb-2 mt-1 text-sm text-muted">Automatic: flags bot clicks, click spam and self-clicks. Clear means nothing suspicious.</p>
        {flags.length ? <table className="table"><tbody>{flags.map((f: any) => <tr key={f.id}><td><Pill tone="bad">{f.kind.replace('_', ' ')}</Pill></td><td>{f.display_name ?? '—'}</td><td className="cell-wrap text-sm text-muted">{f.detail}</td><td className="text-xs">{pt(f.created_at)}</td>
          <td><form action={resolveFlag} className="flex items-center gap-1"><input type="hidden" name="id" value={f.id} /><button formAction={clearFlag} className="btn-ghost btn-sm">Clear</button><label className="flex items-center gap-1 text-xs"><input type="checkbox" name="pause" className="accent-[#B42318]" />pause</label><button formAction={confirmFlag} className="btn-ghost btn-sm text-bad">Confirm</button></form></td></tr>)}</tbody></table>
          : <EmptyState title="Queue is clear" />}
      </div>

      <div id="failed" className="card mt-6 scroll-mt-24"><div className="label mb-2">Failed jobs (7 days)</div>
        {failedRuns.length ? (
          <ul className="divide-y divide-line/10">{failedRuns.map((r: any) => (
            <li key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 text-sm"><span className="font-medium">{jobLabel(r.kind)}</span><span className="text-xs text-muted">{pt(r.started_at)}</span></div>
                {r.detail?.error && <p className="mt-0.5 text-sm text-bad">{String(r.detail.error)}</p>}
                <details className="mt-1 text-xs text-muted"><summary className="cursor-pointer">Details</summary>
                  <ul className="mt-1 max-h-48 space-y-0.5 overflow-auto break-words">{r.detail && typeof r.detail === 'object' ? Object.entries(r.detail).map(([k, v]) => <li key={k}><span className="font-medium text-fg/80">{k.replace(/_/g, ' ')}:</span> {typeof v === 'object' ? readable(v) : String(v)}</li>) : <li>{r.detail ? String(r.detail) : 'No detail recorded.'}</li>}</ul>
                </details>
              </div>
              <form action={dismissRun} className="shrink-0"><input type="hidden" name="id" value={r.id} /><button className="btn-ghost btn-sm" title="Hide it once you have looked at it">Dismiss</button></form>
            </li>
          ))}</ul>
        ) : <p className="text-sm text-muted">No failed jobs in the last 7 days.</p>}
      </div>

      <div id="glitches" className="card mt-6 scroll-mt-24">
        <div className="mb-2 flex items-center justify-between gap-3"><div className="label">Visitor glitches (7 days)</div>
          {glitches.length > 1 && <form action={dismissGlitch}><button className="btn-ghost btn-sm">Dismiss all</button></form>}</div>
        <p className="mb-2 text-xs text-muted">Errors, layout jumps and slow loads reported by visitors&apos; browsers. Self-healed ones fixed themselves before anyone saw them.</p>
        {glitches.length ? (
          <ul className="divide-y divide-line/10">{glitches.map((g) => (
            <li key={g.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 text-sm"><Pill tone={g.kind === 'self-healed' ? 'good' : g.kind === 'cls' || g.kind === 'lcp' ? 'warn' : 'bad'}>{GLITCH_LABEL[g.kind] ?? g.kind}</Pill><code className="text-xs">{g.path}</code><span className="text-xs text-muted">{pt(g.created_at)}</span></div>
                <p className="mt-1 break-words text-sm">{g.msg}</p>
                {g.ua && <p className="mt-0.5 text-xs text-muted">{g.ua}</p>}
              </div>
              <form action={dismissGlitch} className="shrink-0"><input type="hidden" name="id" value={g.id} /><button className="btn-ghost btn-sm">Dismiss</button></form>
            </li>
          ))}</ul>
        ) : <p className="text-sm text-muted">No glitches reported in the last 7 days.</p>}
      </div>

      <div className="card mt-6 overflow-x-auto"><div className="label mb-2">Recent jobs</div>
        <table className="table text-sm"><tbody>{runs.map((r: any) => <tr key={r.id}><td>{jobLabel(r.kind)}</td><td><Pill tone={statusTone(r.status)}>{STATUS_LABEL[r.status] ?? r.status}</Pill></td><td className="whitespace-nowrap text-xs">{pt(r.started_at)}</td><td className="hidden max-w-md truncate text-xs text-muted sm:table-cell" title={readable(r.detail)}>{readable(r.detail).slice(0, 160)}</td></tr>)}</tbody></table>
      </div>

      <details open={!!(sp.error || sp.manual || sp.assigned)} className="card group mt-6 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex cursor-pointer list-none items-start justify-between gap-4 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-uv">
          <div className="min-w-0">
            <div className="text-[17px] font-semibold">Advanced (not needed day to day)</div>
            <p className="mt-0.5 text-sm text-muted">Network connection setup, adding a sale by hand, and sales not yet matched to a creator{unattributed.length ? ` (${unattributed.length} waiting to be assigned)` : ''}.</p>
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
            {unattributed.length ? <table className="table"><tbody>{unattributed.map((u: any) => <tr key={u.id}><td className="text-xs">{new Date(u.occurred_at).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric' })}</td><td className="num">{fmt(u.gross_cents)}</td><td className="max-w-xs truncate text-xs text-muted">{readable(u.raw).slice(0, 140)}</td>
              <td><form action={assignUnattributed} className="flex gap-1"><input type="hidden" name="conversion_id" value={u.id} /><select name="partner_id" className="input !min-h-[32px] text-xs" aria-label="Partner">{partners.map((p: any) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select><select name="offer_id" className="input !min-h-[32px] text-xs" aria-label="Offer">{offers.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}</select><button className="btn-ghost btn-sm">Assign</button></form></td></tr>)}</tbody></table>
              : <p className="text-sm text-muted">None. Every conversion is matched to a partner.</p>}
          </div>
        </div>
      </details>
    </>
  );
}
