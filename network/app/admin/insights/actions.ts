'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin, audit } from '@/lib/auth';
import { createMediaKit, revokeMediaKit, snapshotWeek, weekStartOf, sendWeeklyReport } from '@/lib/insights';
import { appUrl } from '@/lib/settings';

const RANGES = new Set(['week', 'month', 'quarter', 'year', 'all']);

/** Create a brand-safe, shareable media kit. The full link is shown once (only its hash is stored). */
export async function createKitAction(fd: FormData) {
  const u = await requireAdmin();
  const range = String(fd.get('range') ?? 'month');
  const title = String(fd.get('title') ?? '').trim().slice(0, 120) || 'Network report';
  const days = Number(fd.get('days') ?? 30);
  const topCreators = fd.get('top_creators') === 'on';
  const demo = fd.get('demo') === '1';
  const kit = await createMediaKit({ title, range: RANGES.has(range) ? range : 'month', topCreators, days: Number.isFinite(days) ? days : 30, createdBy: u.id, demo });
  await audit(u, 'media_kit.create', kit.id, { title, range, topCreators, days });
  revalidatePath('/admin/insights');
  redirect(`/admin/insights?tab=kits&kit=${encodeURIComponent(`${appUrl()}/media-kit/${kit.token}`)}`);
}

export async function revokeKitAction(fd: FormData) {
  const u = await requireAdmin();
  const id = String(fd.get('id') ?? '');
  if (!/^[0-9a-f-]{36}$/.test(id)) redirect('/admin/insights?tab=kits');
  await revokeMediaKit(id);
  await audit(u, 'media_kit.revoke', id);
  revalidatePath('/admin/insights');
  redirect('/admin/insights?tab=kits&ok=revoked');
}

/** Store (or refresh) snapshots for the last N completed weeks — useful right after launch so trends have history. */
export async function snapshotAction(fd: FormData) {
  const u = await requireAdmin();
  const weeks = Math.max(1, Math.min(26, Number(fd.get('weeks') ?? 4) || 4));
  for (let i = weeks; i >= 1; i--) await snapshotWeek(await weekStartOf(-i), true);
  await audit(u, 'insights.snapshot', '', { weeks });
  revalidatePath('/admin/insights');
  redirect('/admin/insights?tab=weekly&ok=snapshots');
}

export async function sendReportAction() {
  const u = await requireAdmin();
  const wk = await weekStartOf(-1);
  await snapshotWeek(wk, true);
  const n = await sendWeeklyReport(wk);
  await audit(u, 'insights.weekly_report_sent', wk, { recipients: n });
  redirect('/admin/insights?tab=weekly&ok=sent');
}
