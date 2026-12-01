'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { requireAdmin, audit } from '@/lib/auth';
import { runBackup } from '@/lib/backup';

/** "Send backup now": same snapshot + email + stored copy as the 22:00 job, logged in sync_runs and the audit log. */
export async function sendBackupNow() {
  const admin = await requireAdmin();
  const run = (await q(`insert into sync_runs(kind, detail) values ('backup_manual', $1) returning id`, [JSON.stringify({ by: admin.email })]))[0];
  let ok = true;
  try {
    const out = await runBackup(new Date());
    await q(`update sync_runs set status='ok', finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify({ by: admin.email, ...out })]);
    await audit(admin, 'backup.send_now', out.backup_id, out);
  } catch (e: any) {
    ok = false;
    await q(`update sync_runs set status='failed', finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify({ by: admin.email, error: String(e?.message ?? e) })]);
  }
  revalidatePath('/admin/backup');
  redirect(ok ? '/admin/backup?sent=1' : '/admin/backup?error=1');
}
