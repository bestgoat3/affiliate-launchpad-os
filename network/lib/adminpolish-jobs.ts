import { q } from './db';

/**
 * The network's "Test postback" button sends its placeholders unfilled ({amount}, {s1}) or a made-up transaction id
 * ("selftest-..."). The postback route now ignores those pings, but older ones were saved as failed jobs and kept
 * showing as "1 failed job". This deletes them. Idempotent: safe to run on every hourly/daily job and page load.
 */
export async function cleanupTestPostbacks(): Promise<number> {
  const rows = await q(`delete from sync_runs
    where kind = 'postback' and status = 'failed'
      and (coalesce(detail->>'txid', detail->>'transaction_id', '') ilike 'selftest%'
        or detail::text ~ '"\\{[A-Za-z0-9_]+\\}"')
    returning id`);
  return rows.length;
}

/** Hide a failed job the owner has looked at: it stays in the history but no longer counts as failed. */
export async function dismissFailedRun(id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const rows = await q(`update sync_runs set status = 'dismissed', detail = detail || jsonb_build_object('dismissed_at', now())
    where id = $1 and status = 'failed' returning id`, [id]);
  return rows.length > 0;
}
