'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { requireAdmin, audit } from '@/lib/auth';
import { sendRendered } from '@/lib/email';
import { broadcastSchema, saveDraft, queueBroadcast, cancelBroadcast, audience, mergeVars, footerNote, segmentSchema, SAMPLE_VARS } from '@/lib/broadcast';

const s = (fd: FormData, k: string, max = 10000) => String(fd.get(k) ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
const idOf = (fd: FormData) => { const id = s(fd, 'id', 40); return /^[0-9a-f-]{36}$/i.test(id) ? id : ''; };

/** Read the segment fields of the compose form (kind + tier / platform / picked ids). */
async function segmentFromForm(fd: FormData) {
  const kind = s(fd, 'segment', 20);
  return { kind, tier: s(fd, 'tier', 40), platform: s(fd, 'platform', 20), ids: fd.getAll('ids').map(String).slice(0, 5000) };
}

export async function saveBroadcast(fd: FormData) {
  const admin = await requireAdmin();
  const raw = await segmentFromForm(fd);
  const seg = raw.kind === 'tier' ? { kind: 'tier', tier: raw.tier } : raw.kind === 'platform' ? { kind: 'platform', platform: raw.platform } : raw.kind === 'custom' ? { kind: 'custom', ids: raw.ids } : { kind: raw.kind };
  const parsed = broadcastSchema.safeParse({ channel: s(fd, 'channel', 10) || 'email', subject: s(fd, 'subject', 200), body: s(fd, 'body'), segment: seg });
  const id = idOf(fd);
  if (!parsed.success) redirect(`/admin/broadcast?${id ? `id=${id}&` : ''}error=${encodeURIComponent(parsed.error.issues[0]?.message ?? 'Check the form.')}`);
  let saved = '';
  try { saved = await saveDraft(parsed.data, admin.id, id || undefined); } catch (e: any) { redirect(`/admin/broadcast?error=${encodeURIComponent(String(e?.message ?? e))}`); }
  await audit(admin, 'broadcast.save', saved, { channel: parsed.data.channel, segment: parsed.data.segment.kind });
  redirect(`/admin/broadcast?id=${saved}`);
}

/** Send the owner a test: the real email with the first recipient's merge fields (sample values when the audience is empty). */
export async function sendBroadcastTest(fd: FormData) {
  const admin = await requireAdmin();
  const id = idOf(fd);
  const b = id ? await one(`select * from broadcasts where id=$1`, [id]) : null;
  if (!b) redirect('/admin/broadcast');
  const first = (await audience(segmentSchema.parse(b.segment), b.channel))[0];
  const vars = first ? (await mergeVars([first.id])).get(first.id) ?? SAMPLE_VARS : SAMPLE_VARS;
  if (b.channel === 'sms') await sendRendered('broadcast_test', admin.email, '[Test SMS] {{brand}} broadcast', `SMS preview (${b.body.length} characters):\n\n${b.body}`, vars, b.id);
  else await sendRendered('broadcast_test', admin.email, `[Test] ${b.subject}`, b.body, vars, b.id, { footerNote: await footerNote() });
  await audit(admin, 'broadcast.test', b.id);
  redirect(`/admin/broadcast?id=${b.id}&tested=1`);
}

export async function sendBroadcast(fd: FormData) {
  const admin = await requireAdmin();
  const id = idOf(fd);
  if (!id) redirect('/admin/broadcast');
  if (fd.get('confirm') !== 'on') redirect(`/admin/broadcast?id=${id}&error=${encodeURIComponent('Tick the confirmation box to send.')}`);
  let n = 0;
  try { n = await queueBroadcast(id); } catch (e: any) { redirect(`/admin/broadcast?id=${id}&error=${encodeURIComponent(String(e?.message ?? e))}`); }
  await audit(admin, 'broadcast.send', id, { recipients: n });
  revalidatePath('/admin/broadcast');
  redirect(`/admin/broadcast?id=${id}&queued=${n}`);
}

export async function cancelBroadcastAction(fd: FormData) {
  const admin = await requireAdmin();
  const id = idOf(fd);
  if (id) { await cancelBroadcast(id); await audit(admin, 'broadcast.cancel', id); }
  redirect(id ? `/admin/broadcast?id=${id}` : '/admin/broadcast');
}
