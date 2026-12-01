'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import { requirePartner, ipHashFromHeaders } from '@/lib/auth';
import { alertOwner } from '@/lib/email';
import { setStage } from '@/lib/vetting';
import { createLink } from '@/lib/links';
import { QUIZ } from '@/lib/quiz';
import { socialsFromForm } from '@/lib/socials';


async function patch(partnerId: string, obj: Record<string, unknown>) {
  await q(`update partners set onboarding = onboarding || $2::jsonb where id=$1`, [partnerId, JSON.stringify(obj)]);
  revalidatePath('/app/onboarding');
}

export async function signAgreement(fd: FormData) {
  const { partner } = await requirePartner({ allowOnboarding: true });
  const name = String(fd.get('signature') ?? '').trim();
  if (name.length < 3 || fd.get('agree') !== 'on') redirect('/app/onboarding?error=sign');
  await patch(partner.id, { agreement: { signed_name: name.slice(0, 120), signed_at: new Date().toISOString(), ip_hash: await ipHashFromHeaders(), version: '2026-12' } });
}

export async function saveProfile(fd: FormData) {
  const { partner } = await requirePartner({ allowOnboarding: true });
  const display = String(fd.get('display_name') ?? '').trim().slice(0, 60);
  if (display.length < 2) redirect('/app/onboarding?error=profile');
  await q(`update partners set display_name=$2, leaderboard_opt_in=$3, socials=$4 where id=$1`, [partner.id, display, fd.get('leaderboard') === 'on', JSON.stringify(socialsFromForm(fd))]);
  await patch(partner.id, { profile: { done_at: new Date().toISOString(), primary_platform: String(fd.get('platform') ?? '').slice(0, 40) } });
}

export async function confirmPayout() {
  const { partner } = await requirePartner({ allowOnboarding: true });
  // We never store bank or card numbers. The hosted provider holds them; we only keep a status flag.
  await patch(partner.id, { payout: { status: process.env.PAYOUT_ONBOARDING_URL ? 'submitted' : 'requested', at: new Date().toISOString() } });
}

export async function confirmTax() {
  const { partner } = await requirePartner({ allowOnboarding: true });
  await patch(partner.id, { tax: { status: process.env.TAX_FORM_URL ? 'submitted' : 'requested', at: new Date().toISOString() } });
}

export async function submitQuiz(fd: FormData) {
  const { partner } = await requirePartner({ allowOnboarding: true });
  const correct = QUIZ.filter((x, i) => Number(fd.get(`q${i}`)) === x.a).length;
  if (correct < QUIZ.length) redirect(`/app/onboarding?quiz=${correct}`);
  await patch(partner.id, { quiz: { passed_at: new Date().toISOString(), score: correct } });
}

export async function finishOnboarding(fd: FormData) {
  const { partner } = await requirePartner({ allowOnboarding: true });
  const p = await one(`select onboarding from partners where id=$1`, [partner.id]);
  const ob = p?.onboarding ?? {};
  if (!ob.agreement || !ob.profile || !ob.payout || !ob.tax || !ob.quiz) redirect('/app/onboarding?error=steps');
  const offers = fd.getAll('offers').map(String).slice(0, 10);
  if (!offers.length) redirect('/app/onboarding?error=offers');
  for (const offerId of offers) await createLink(partner.id, offerId, null, 'Main link');
  await q(`update partners set status='active', onboarding = onboarding || jsonb_build_object('completed_at', now(), 'picked_offers', $2::jsonb) where id=$1`, [partner.id, JSON.stringify(offers)]);
  const app = await one(`select id from applications where partner_id=$1`, [partner.id]);
  if (app) { await setStage(app.id, 'onboarded'); await setStage(app.id, 'active'); }
  if (!partner.is_demo) await alertOwner(`${partner.display_name} finished onboarding`, `${partner.display_name} is active and generated ${offers.length} link(s).`);
  redirect('/app?welcome=1');
}
