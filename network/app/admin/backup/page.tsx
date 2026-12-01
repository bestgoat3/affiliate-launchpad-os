import { q } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { fmt } from '@/lib/money';
import { nextPayoutDate } from '@/lib/backup';
import { Pill } from '@/components/ui';
import { AdminHead, Panel, Kpi, TableWrap, Banner, EmptyState } from '@/components/admin/kit';
import { sendBackupNow } from './actions';
import CopyButton from '@/components/CopyButton';
import { appUrl, getSetting } from '@/lib/settings';
import { sheetFeedUrl } from '@/lib/sheet-feed';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Backup' };

/** "2026-12-30" -> "Dec 30" (adds the year only when it isn't this year). */
const shortIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y !== new Date().getUTCFullYear() ? { year: 'numeric' } : {}), timeZone: 'UTC' });
};
const tzShort = (tz: string) => (tz === 'America/New_York' ? 'ET' : tz === 'America/Los_Angeles' ? 'PT' : tz === 'America/Chicago' ? 'CT' : tz === 'America/Denver' ? 'MT' : '');

export default async function Backup({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tz = (await getSetting<string>('backup_timezone').catch(() => null)) || 'America/New_York';
  const zone = tzShort(tz);
  // The tile shows just the day ("Nov 30") so it fits a phone screen; the time goes in the line under it.
  const day = (d: string | Date) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: tz });
  const time = (d: string | Date) => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz }) + (zone ? ` ${zone}` : '');
  const when = (d: string | Date) => new Date(d).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz }) + (zone ? ` ${zone}` : '');
  const nextPayout = nextPayoutDate(new Date());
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
        sub={<>Every night at 10 PM {zone === 'ET' ? 'Eastern' : zone ? zone : 'your time'} we email you a full backup of every creator: contact details, status, clicks, earnings and what they are owed. Your Google Sheet updates from it automatically, and recent backups are kept below so you can download any of them.</>}
        right={<>
          <form action={sendBackupNow}><button className="btn-primary btn-sm">Send backup now</button></form>
          <a href={dl('creators')} className="btn-ghost btn-sm">Download CSV</a>
          <a href={dl('json')} className="btn-ghost btn-sm">Download full backup</a>
        </>} />
      {sp.sent && <Banner tone="good">Backup taken and emailed to the owner.</Banner>}
      {sp.error && <Banner tone="bad">The backup didn&apos;t go through, so nothing was emailed. The reason is on the Sync health page.</Banner>}
      {sp.undelivered && <Banner tone="bad">The backup was saved below, but the email didn&apos;t reach you. The reason is on the Sync health page.</Banner>}

      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Last backup" value={latest ? day(latest.taken_at) : 'None yet'} hint={latest ? `${time(latest.taken_at)}${last ? ` · ${last.status === 'ok' ? 'emailed' : last.status === 'failed' ? 'not emailed' : last.status}` : ''}` : `First one tonight at 10 PM${zone ? ` ${zone}` : ''}`} />
        <Kpi label="Creators in backup" value={latest?.creators ?? 0} hint={latest?.date ? `As of ${shortIso(latest.date)}` : undefined} />
        <Kpi label="Creator net this month" value={Number(latest?.net_mtd ?? 0)} money hint="As of the last backup" />
        <Kpi label="Owed to creators" value={Number(latest?.owed ?? 0)} money hint={`Next payout ${shortIso(nextPayout)}`} />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
        <Panel title="Recent backups" eyebrow="Backup history" pad={false}>
          {list.length ? (
            <TableWrap>
              <table className="table text-sm">
                <thead><tr><th>Taken</th><th className="num">Creators</th><th className="num">This month</th><th className="num">All time</th><th>Download</th></tr></thead>
                <tbody>{list.map((b: any) => (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap">{when(b.taken_at)}</td>
                    <td className="num">{b.creators}</td>
                    <td className="num">{fmt(Number(b.net_mtd ?? 0))}</td>
                    <td className="num">{fmt(Number(b.net_lifetime ?? 0))}</td>
                    <td className="whitespace-nowrap"><a className="text-uv underline" href={dl('creators', b.id)}>CSV</a> · <a className="text-uv underline" href={dl('totals', b.id)}>Totals</a> · <a className="text-uv underline" href={dl('json', b.id)}>Full</a></td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrap>
          ) : <div className="p-5"><EmptyState icon="clock" title="No backups yet" body={`The first one goes out tonight at 10 PM${zone ? ` ${zone}` : ''}, or send one now.`} /></div>}
        </Panel>
        <Panel title="Recent sends">
          {runs.length ? (
            <ul className="space-y-2.5 text-sm">{runs.map((r: any, i: number) => (
              <li key={i} className="flex items-center justify-between gap-3">
                <span><span className="font-medium">{r.kind === 'cron_nightly' ? 'Nightly' : 'By hand'}</span> <span className="text-muted">{when(r.started_at)}</span></span>
                <Pill tone={r.status === 'ok' ? 'good' : r.status === 'failed' ? 'bad' : 'neutral'}>{r.status === 'ok' ? 'sent' : r.status === 'running' ? 'sending' : r.status}</Pill>
              </li>
            ))}</ul>
          ) : <p className="text-sm text-muted">No runs yet.</p>}
          <p className="mt-4 text-xs text-muted">Backups contain creators&apos; personal details, so keep downloaded files private. Every download is recorded in the Audit log.</p>
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="Google Sheet live feed" eyebrow="Noblevant Creator Ledger">
          <p className="text-sm text-muted">Already set up? Nothing to do: the sheet refreshes itself about every hour with the latest nightly backup. To set it up, copy each formula and paste it into the cell shown in your sheet. Keep these links private: anyone who has one can see creator contact details and earnings.</p>
          {feeds[0].url ? (
            <ul className="mt-4 space-y-4 text-sm">{feeds.map((f) => {
              const formula = `=IMPORTDATA("${f.url}")`;
              return (
                <li key={f.file} className="space-y-1.5">
                  <div className="font-medium">{f.name} tab <span className="text-muted">(paste in cell <code>{f.cell}</code>)</span></div>
                  <div className="flex items-center gap-2"><code className="min-w-0 flex-1 break-all rounded bg-black/5 px-2 py-1 text-xs">{formula}</code><CopyButton text={formula} label="Copy formula" /></div>
                </li>
              );
            })}</ul>
          ) : <p className="mt-3 text-sm">The sheet link isn&apos;t switched on for this site yet. Ask your developer to turn on the private sheet feed.</p>}
        </Panel>
      </div>
    </>
  );
}
