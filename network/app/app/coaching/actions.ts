'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requirePartner } from '@/lib/auth';
import { bookCoaching, cancelCoaching, cleanQuestionnaire, saveCoachingDraft } from '@/lib/coaching';
import { rateLimit } from '@/lib/ratelimit';

const str = (fd: FormData, k: string, n: number) => String(fd.get(k) ?? '').trim().slice(0, n);

export async function saveQuestionnaire(fd: FormData) {
  const { partner } = await requirePartner();
  const qn = cleanQuestionnaire({ goal: fd.get('goal'), platforms: fd.getAll('platforms'), blockers: fd.get('blockers'), monthly_target: fd.get('monthly_target') });
  if (qn.goal.length < 3) redirect('/app/coaching?error=goal');
  await saveCoachingDraft(partner.id, qn);
  revalidatePath('/app/coaching');
  redirect('/app/coaching?step=2');
}

export async function bookCoachingSlot(fd: FormData) {
  const { partner } = await requirePartner();
  if (!rateLimit(`coach:${partner.id}`, 10, 3600_000)) redirect('/app/coaching?error=rate');
  const r = await bookCoaching(partner.id, str(fd, 'start', 40), { phone: str(fd, 'phone', 40), note: str(fd, 'note', 500), tz: str(fd, 'tz', 64) });
  revalidatePath('/app/coaching'); revalidatePath('/app');
  if (!r.ok) redirect(`/app/coaching?step=2&error=${r.error}`);
  redirect(`/app/coaching?booked=${r.rescheduled ? 'moved' : '1'}`);
}

export async function cancelCoachingCall() {
  const { partner } = await requirePartner();
  await cancelCoaching(partner.id);
  revalidatePath('/app/coaching'); revalidatePath('/app');
  redirect('/app/coaching?cancelled=1');
}
