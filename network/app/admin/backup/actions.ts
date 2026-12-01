'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { runBackup } from '@/lib/backup';

/**
 * "Send backup now": same snapshot + email + stored copy as the 22:00 job, logged in sync_runs. runBackup writes the
 * audit row itself (backup.send_now), on success and on failure.
 */
export async function sendBackupNow() {
  const admin = await requireAdmin();
  const run = (await q(`insert into sync_runs(kind, detail) values ('backup_manual', $1) returning id`, [JSON.stringify({ by: admin.email })]))[0];
  let result: 'sent' | 'undelivered' | 'error' = 'sent';
  try {
    const out = await runBackup(new Date(), { actor: admin });
    if (!out.ok) result = 'undelivered';
    await q(`update sync_runs set status=$3, finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify({ by: admin.email, ...out }), out.ok ? 'ok' : 'failed']);
  } catch (e: any) {
    result = 'error';
    await q(`update sync_runs set status='failed', finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify({ by: admin.email, error: String(e?.message ?? e) })]);
  }
  revalidatePath('/admin/backup');
  redirect(result === 'sent' ? '/admin/backup?sent=1' : result === 'undelivered' ? '/admin/backup?undelivered=1' : '/admin/backup?error=1');
}
