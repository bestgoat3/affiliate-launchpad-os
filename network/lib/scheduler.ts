import { q, one, tx } from './db';
import { runHourly, runDaily } from './jobs';
import { runBackup } from './backup';
import { processBroadcastQueue } from './broadcast';

export type JobKind = 'hourly' | 'daily' | 'nightly';
const TZ = 'America/Los_Angeles';
const LOCK_KEY = 728311; // pg advisory lock id for job claims

/** Local wall-clock parts in the report timezone. */
export function laParts(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}

/** Which job periods are due right now: hourly at :05 every hour, daily at 07:00, nightly backup at 22:00 Los Angeles. */
export function duePeriods(d = new Date()): { kind: JobKind; period: string }[] {
  const t = laParts(d);
  const due: { kind: JobKind; period: string }[] = [];
  if (t.minute >= 5) due.push({ kind: 'hourly', period: `${t.date}T${String(t.hour).padStart(2, '0')}` });
  if (t.hour >= 7) due.push({ kind: 'daily', period: t.date });
  if (t.hour >= 22) due.push({ kind: 'nightly', period: t.date });
  return due;
}

/**
 * Claim a job period. pg_try_advisory_xact_lock serialises claimers (a second replica or an overlapping
 * trigger gets false and backs off); the job_claims primary key makes each period run once, ever.
 */
export async function claim(kind: JobKind, period: string): Promise<boolean> {
  return tx(async (t) => {
    const lock = (await t.query<{ ok: boolean }>(`select pg_try_advisory_xact_lock($1) as ok`, [LOCK_KEY]))[0];
    if (!lock?.ok) return false;
    const r = await t.query(`insert into job_claims(kind, period) values ($1,$2) on conflict do nothing returning kind`, [kind, period]);
    return r.length > 0;
  });
}

export async function runJob(kind: JobKind, period: string, trigger: 'scheduler' | 'cron' | 'manual'): Promise<{ ran: boolean; out?: unknown; error?: string }> {
  if (!(await claim(kind, period))) return { ran: false };
  const run = (await q(`insert into sync_runs(kind, detail) values ($1, $2) returning id`, [`cron_${kind}`, JSON.stringify({ period, trigger })]))[0];
  try {
    const out = kind === 'daily' ? await runDaily() : kind === 'nightly' ? await runBackup(new Date()) : await runHourly();
    await q(`update sync_runs set status='ok', finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify({ period, trigger, ...out })]);
    return { ran: true, out };
  } catch (e: any) {
    const error = String(e?.message ?? e);
    await q(`delete from job_claims where kind=$1 and period=$2`, [kind, period]); // retry next minute (job steps are idempotent)
    await q(`update sync_runs set status='failed', finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify({ period, trigger, error })]);
    return { ran: true, error };
  }
}

/** Run whatever is due now (each period at most once). Safe to call as often as you like. */
export async function tick(now = new Date(), trigger: 'scheduler' | 'cron' = 'scheduler') {
  const results: Record<string, unknown> = {};
  for (const d of duePeriods(now)) results[d.kind] = await runJob(d.kind, d.period, trigger);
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
  console.log('[scheduler] started: hourly at :05, daily at 07:00, nightly backup at 22:00 America/Los_Angeles');
}

export async function lastRuns() {
  return q(`select kind, status, started_at, finished_at, detail from sync_runs where kind in ('cron_hourly','cron_daily','cron_nightly') order by started_at desc limit 10`);
}
export async function hasRun(kind: JobKind, period: string) {
  return !!(await one(`select 1 from job_claims where kind=$1 and period=$2`, [kind, period]));
}
