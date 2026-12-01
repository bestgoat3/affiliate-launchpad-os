'use server';
import { revalidatePath } from 'next/cache';
import { requirePartner } from '@/lib/auth';
import { recordVideo, markChapter, patchXp, RULES_VIDEO } from '@/lib/welcome';

// First-week experience actions. All scoped to the signed-in partner; nothing here trusts client-sent ids.

export async function recordVideoProgress(videoId: string, pct: number): Promise<number> {
  const { partner } = await requirePartner({ allowOnboarding: true });
  const best = await recordVideo(partner.id, String(videoId).slice(0, 40), Number(pct) || 0);
  // Only the dashboard welcome videos change /app. The onboarding rules video must not refresh the page mid-quiz.
  if (best >= 90 && videoId !== RULES_VIDEO) revalidatePath('/app');
  return best;
}

export async function markChapterDone(chapterId: string): Promise<void> {
  const { partner } = await requirePartner();
  await markChapter(partner.id, String(chapterId).slice(0, 40));
  revalidatePath('/app');
}

export async function completeTour(): Promise<void> {
  const { partner } = await requirePartner();
  await patchXp(partner.id, { tour: { completed_at: new Date().toISOString() } });
  revalidatePath('/app');
}

export async function skipWelcome(): Promise<void> {
  const { partner } = await requirePartner();
  await patchXp(partner.id, { skipped_at: new Date().toISOString() });
  revalidatePath('/app');
}

export async function dismissWelcome(): Promise<void> {
  const { partner } = await requirePartner();
  await patchXp(partner.id, { dismissed_at: new Date().toISOString(), skipped_at: new Date().toISOString() });
  revalidatePath('/app');
}
