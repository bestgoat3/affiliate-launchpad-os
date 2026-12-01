import { q } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { fmt } from '@/lib/money';
import { fmtDate, BACKUP_START, BACKUP_END } from '@/lib/backup';
import { Pill } from '@/components/ui';
import { AdminHead, Panel, Kpi, TableWrap, Banner, EmptyState } from '@/components/admin/kit';
import { sendBackupNow } from './actions';
import CopyButton from '@/components/CopyButton';
import { appUrl } from '@/lib/settings';
import { sheetFeedUrl } from '@/lib/sheet-feed';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Backup' };

const short = (d: string | Date) => new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' });
const when = (d: string | Date) => new Date(d).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }) + ' PT';

export default async function Backup({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [runs, list] = await Promise.all([
    q(`select kind, status, started_at, finished_at, detail from sync_runs where kind in ('cron_nightly','backup_manual') order by started_at desc limit 8`),
    q(`select id, taken_at, data->>'date' as date, jsonb_array_length(coalesce(data->'creators','[]'::jsonb))::int creators,
        (data->'totals'->>'net_lifetime_cents')::bigint net_lifetime, (data->'totals'->>'net_mtd_cents')::bigint net_mtd, (data->'totals'->>'owed_cents')::bigint owed,
        data->>'next_payout' next_payout
      from backups order by taken_at desc limit 80`),
  ]);
  const last: any = runs[0];
  const latest: any = list[0];
  const feeds = [
    { name: 'Creators', file: 'creators.csv' as const, cell: 'Creators!A2', url: sheetFeedUrl(appUrl(), 'creators.csv') },
    { name: 'Daily log', file: 'daily.csv' as const, cell: "'Daily log'!A2", url: sheetFeedUrl(appUrl(), 'daily.csv') },
  ];
  const dl = (file: string, id?: string) => `/admin/backup/download?file=${file}${id ? `&id=${id}` : ''}`;
  return (
    <>
      <AdminHead eyebrow="Money" title="Backup"
        sub={<>Every night at 10:00 PM (report timezone) a full snapshot of every creator (contact details, status, earnings, balances, clicks) is emailed to the owner with creators.csv, totals.csv and backup.json attached, and the last 60 nightly and 20 manual backups are kept here. The emails log keeps only the summary. The email also carries the JSON between <code>{BACKUP_START}</code> and <code>{BACKUP_END}</code> so a scheduled task can read it from Gmail.</>}
        right={<>
          <form action={sendBackupNow}><button className="btn-primary btn-sm">Send backup now</button></form>
          <a href={dl('creators')} className="btn-ghost btn-sm">Download CSV</a>
          <a href={dl('json')} className="btn-ghost btn-sm">Download JSON</a>
        </>} />
      {sp.sent && <Banner tone="good">Backup taken and emailed to the owner.</Banner>}
      {sp.error && <Banner tone="bad">The backup failed. The error is in Sync health; nothing was emailed.</Banner>}
      {sp.undelivered && <Banner tone="bad">The backup was taken and stored below, but the email was not delivered to the owner. The reason is in Sync health.</Banner>}

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Last backup" value={latest ? short(latest.taken_at) : 'None yet'} hint={last ? `${last.kind === 'cron_nightly' ? 'Nightly job' : 'Manual'} · ${last.status}` : 'First run tonight at 10:00 PM PT'} />
        <Kpi label="Creators in backup" value={latest?.creators ?? 0} hint={latest ? `As of ${latest.date}` : undefined} />
        <Kpi label="Creator net this month" value={Number(latest?.net_mtd ?? 0)} money hint="Up to the snapshot, including today" />
        <Kpi label="Owed to creators" value={Number(latest?.owed ?? 0)} money hint={latest?.next_payout ? `Next payout ${fmtDate(latest.next_payout)}` : undefined} />
      </section>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Panel title="Recent backups" eyebrow={`${list.length} kept (60 nightly + 20 manual)`} pad={false}>
          {list.length ? (
            <TableWrap>
              <table className="table text-sm">
                <thead><tr><th>Taken</th><th className="num">Creators</th><th className="num">Net MTD</th><th className="num">Net lifetime</th><th>Download</th></tr></thead>
                <tbody>{list.map((b: any) => (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap">{when(b.taken_at)}</td>
                    <td className="num">{b.creators}</td>
                    <td className="num">{fmt(Number(b.net_mtd ?? 0))}</td>
                    <td className="num">{fmt(Number(b.net_lifetime ?? 0))}</td>
                    <td className="whitespace-nowrap"><a className="text-uv underline" href={dl('creators', b.id)}>CSV</a> · <a className="text-uv underline" href={dl('totals', b.id)}>Totals</a> · <a className="text-uv underline" href={dl('json', b.id)}>JSON</a></td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrap>
          ) : <div className="p-5"><EmptyState icon="clock" title="No backups yet" body="The first one runs tonight at 10:00 PM PT, or send one now." /></div>}
        </Panel>
        <Panel title="Job runs">
          {runs.length ? (
            <ul className="space-y-2.5 text-sm">{runs.map((r: any, i: number) => (
              <li key={i} className="flex items-center justify-between gap-3">
                <span><span className="font-medium">{r.kind === 'cron_nightly' ? 'Nightly' : 'Manual'}</span> <span className="text-muted">{when(r.started_at)}</span></span>
                <Pill tone={r.status === 'ok' ? 'good' : r.status === 'failed' ? 'bad' : 'neutral'}>{r.status}</Pill>
              </li>
            ))}</ul>
          ) : <p className="text-sm text-muted">No runs yet.</p>}
          <p className="mt-4 text-xs text-muted">Downloads are logged in the Audit log. Files contain personal data: keep them private.</p>
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="Google Sheet live feed" eyebrow="Noblevant Creator Ledger">
          <p className="text-sm text-muted">Paste each formula into the cell shown; the sheet keeps its own header row. Google refreshes IMPORTDATA about every hour, and the data is the latest 10:00 PM backup. These links are private: anyone with one can read creator contact details and earnings.</p>
          {feeds[0].url ? (
            <ul className="mt-4 space-y-4 text-sm">{feeds.map((f) => {
              const formula = `=IMPORTDATA("${f.url}")`;
              return (
                <li key={f.file} className="space-y-1.5">
                  <div className="font-medium">{f.name} <span className="text-muted">({f.file}, paste in <code>{f.cell}</code>)</span></div>
                  <div className="flex items-center gap-2"><code className="min-w-0 flex-1 break-all rounded bg-black/5 px-2 py-1 text-xs">{f.url}</code><CopyButton text={f.url!} label="Copy URL" /></div>
                  <div className="flex items-center gap-2"><code className="min-w-0 flex-1 break-all rounded bg-black/5 px-2 py-1 text-xs">{formula}</code><CopyButton text={formula} label="Copy formula" /></div>
                </li>
              );
            })}</ul>
          ) : <p className="mt-3 text-sm">The feed is off: set <code>CRON_SECRET</code> (or <code>POSTBACK_TOKEN</code>) to at least 16 characters to enable it.</p>}
        </Panel>
      </div>
    </>
  );
}
