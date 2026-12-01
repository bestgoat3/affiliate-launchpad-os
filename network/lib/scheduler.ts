import { q, one, tx } from './db';
import { runHourly, runDaily } from './jobs';
import { runBackup, BackupRetryError } from './backup';
import { processBroadcastQueue } from './broadcast';
import { getSetting } from './settings';

export type JobKind = 'hourly' | 'daily' | 'nightly';
const TZ = 'America/Los_Angeles';
const LOCK_KEY = 728311; // pg advisory lock id for job claims

/** Local wall-clock parts in a timezone (Los Angeles by default). */
export function laParts(d = new Date(), tz = TZ) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}

const prevDate = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/**
 * Which job periods are due right now: hourly at :05 every hour and daily at 07:00 (Los Angeles), and the nightly
 * backup for the most recent 22:00 in the report timezone. Until the next 22:00 that is still yesterday's period,
 * so a backup missed because the server was down (or a run that died) is caught up instead of skipped.
 */
export function duePeriods(d = new Date(), reportTz = TZ, backupTz = reportTz): { kind: JobKind; period: string }[] {
  const t = laParts(d);
  const due: { kind: JobKind; period: string }[] = [];
  if (t.minute >= 5) due.push({ kind: 'hourly', period: `${t.date}T${String(t.hour).padStart(2, '0')}` });
  if (t.hour >= 7) due.push({ kind: 'daily', period: t.date });
  // The nightly backup fires at 22:00 in the owner's own timezone (setting backup_timezone, default Eastern).
  const r = laParts(d, backupTz);
  due.push({ kind: 'nightly', period: r.hour >= 22 ? r.date : prevDate(r.date) });
  return due;
}

/** Minutes after which an unfinished claim is considered dead (process killed mid-run) and may be taken over. */
const STALE_MINUTES: Record<JobKind, number> = { hourly: 50, daily: 120, nightly: 15 };
/** Failed nightly runs per period before the job gives up for that period (the failure stays visible in Sync health). */
export const NIGHTLY_MAX_RUNS = 5;

/**
 * Claim a job period. pg_try_advisory_xact_lock serialises claimers (a second replica or an overlapping
 * trigger gets false and backs off); the job_claims primary key makes each period run once, ever.
 */
export async function claim(kind: JobKind, period: string): Promise<boolean> {
  return tx(async (t) => {
    const lock = (await t.query<{ ok: boolean }>(`select pg_try_advisory_xact_lock($1) as ok`, [LOCK_KEY]))[0];
    if (!lock?.ok) return false;
    const r = await t.query(`insert into job_claims(kind, period) values ($1,$2) on conflict (kind, period) do update set claimed_at = now()
      where job_claims.finished_at is null and job_claims.claimed_at < now() - make_interval(mins => $3) returning kind`, [kind, period, STALE_MINUTES[kind]]);
    return r.length > 0;
  });
}

/** The snapshot instant for a nightly period: now, or the end of that day (report timezone) when catching up later. */
async function nightlyAsOf(period: string, now: Date): Promise<Date> {
  const end = (await one<{ t: string | Date }>(`select ((($1::date + 1)::timestamp at time zone report_tz()) - interval '1 millisecond') as t`, [period]))!.t;
  const e = new Date(end);
  return now < e ? now : e;
}

export async function runJob(kind: JobKind, period: string, trigger: 'scheduler' | 'cron' | 'manual', now = new Date()): Promise<{ ran: boolean; out?: unknown; error?: string }> {
  if (!(await claim(kind, period))) return { ran: false };
  // A run of this period that never finished (its process died) is marked as such; this run takes over.
  await q(`update sync_runs set status='failed', finished_at=now(), detail = detail || '{"error":"interrupted: the process stopped before the job finished"}'::jsonb
    where kind=$1 and status='running' and detail->>'period'=$2`, [`cron_${kind}`, period]);
  const run = (await q(`insert into sync_runs(kind, detail) values ($1, $2) returning id`, [`cron_${kind}`, JSON.stringify({ period, trigger })]))[0];
  const finish = () => q(`update job_claims set finished_at=now() where kind=$1 and period=$2`, [kind, period]);
  try {
    const out: any = kind === 'daily' ? await runDaily() : kind === 'nightly' ? await runBackup(await nightlyAsOf(period, now), { period }) : await runHourly();
    // A backup that was stored but not delivered (and will not be retried) is a failed run, so Sync health shows it.
    const problem: string | undefined = kind === 'nightly' && out && out.ok === false ? out.problem : undefined;
    await q(`update sync_runs set status=$3, finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify({ period, trigger, ...out }), problem ? 'failed' : 'ok']);
    await finish();
    return problem ? { ran: true, out, error: problem } : { ran: true, out };
  } catch (e: any) {
    const error = String(e?.message ?? e);
    // Retry next minute (job steps are idempotent; a nightly retry reuses the stored backup and skips recipients already
    // sent). The nightly job stops after NIGHTLY_MAX_RUNS failed runs instead of retrying all day.
    const failures = kind === 'nightly' ? Number((await one<{ n: number }>(`select count(*)::int n from sync_runs where kind='cron_nightly' and status='failed' and detail->>'period'=$1`, [period]))?.n ?? 0) + 1 : 0;
    const retry = kind !== 'nightly' || failures < NIGHTLY_MAX_RUNS;
    if (retry) await q(`delete from job_claims where kind=$1 and period=$2`, [kind, period]);
    else await finish();
    await q(`update sync_runs set status='failed', finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify({ period, trigger, error, retry, ...(e instanceof BackupRetryError ? { delivery: true } : {}) })]);
    return { ran: true, error };
  }
}

/** Run whatever is due now (each period at most once). Safe to call as often as you like. */
export async function tick(now = new Date(), trigger: 'scheduler' | 'cron' = 'scheduler') {
  const results: Record<string, unknown> = {};
  const reportTz = (await getSetting<string>('report_timezone').catch(() => null)) || TZ;
  const backupTz = (await getSetting<string>('backup_timezone').catch(() => null)) || 'America/New_York';
  for (const d of duePeriods(now, reportTz, backupTz)) results[d.kind] = await runJob(d.kind, d.period, trigger, now);
  // Broadcast queue: every tick sends the next batch (at most 50 per rolling minute), never the same recipient twice.
  results.broadcast = await processBroadcastQueue().catch((e) => ({ error: String(e?.message ?? e) }));
  return results;
}

const g = globalThis as unknown as { __scheduler?: ReturnType<typeof setInterval> };

/** Started once per Node process from instrumentation.ts. Checks every minute; missed runs catch up after restarts. */
export function startScheduler(): void {
  if (g.__scheduler) return;
  const safeTick = () => { tick().catch((e) => console.error('[scheduler]', e)); };
  setTimeout(safeTick, 15_000); // let the server finish booting
  g.__scheduler = setInterval(safeTick, 60_000);
  g.__scheduler.unref?.();
  console.log('[scheduler] started: hourly at :05, daily at 07:00, nightly backup at 22:00 owner time (backup_timezone, default America/New_York)');
}

export async function lastRuns() {
  return q(`select kind, status, started_at, finished_at, detail from sync_runs where kind in ('cron_hourly','cron_daily','cron_nightly') order by started_at desc limit 10`);
}
export async function hasRun(kind: JobKind, period: string) {
  return !!(await one(`select 1 from job_claims where kind=$1 and period=$2`, [kind, period]));
}
