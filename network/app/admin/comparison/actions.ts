'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { q, one } from '@/lib/db';
import { requireAdmin, audit } from '@/lib/auth';
import { resolveLp, clearComparisonCaches } from '@/lib/comparison';
import { clearLinkCache } from '@/lib/tracking';

export async function setComparisonMode(fd: FormData) {
  const u = await requireAdmin();
  const id = String(fd.get('offer_id') ?? '');
  const mode = String(fd.get('mode') ?? 'auto');
  if (!/^[0-9a-f-]{36}$/.test(id) || !['auto', 'direct', 'comparison'].includes(mode)) redirect('/admin/comparison?error=1');
  // 'auto' = automatic detection; the column is NOT NULL (default 'direct'), so automatic is stored as 'auto'.
  await q(`update offers set destination_mode=$2 where id=$1`, [id, mode]);
  clearLinkCache();
  await audit(u, 'offer.comparison_mode', id, { mode });
  revalidatePath('/admin/comparison');
  redirect('/admin/comparison?saved=1');
}

/** Re-follow the offer's link now (one request to the network; a page view there, not a click). */
export async function reResolve(fd: FormData) {
  const u = await requireAdmin();
  const id = String(fd.get('offer_id') ?? '');
  const o = await one<{ destination_url: string }>(`select destination_url from offers where id=$1`, [id]);
  if (!o) redirect('/admin/comparison?error=1');
  const r = await resolveLp(id, o.destination_url, { force: true });
  clearComparisonCaches();
  await audit(u, 'offer.comparison_resolve', id, { result: r === undefined ? 'failed' : r ? 'comparison' : 'direct' });
  revalidatePath('/admin/comparison');
  redirect(`/admin/comparison?${r === undefined ? 'error=resolve' : 'saved=1'}`);
}
