'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, one, asPartner } from '@/lib/db';
import { requirePartner, ipHashFromHeaders } from '@/lib/auth';
import { alertOwner, sendEmail } from '@/lib/email';
import { setStage } from '@/lib/vetting';
import { createLink } from '@/lib/links';
import { ensureDefaultLinks } from '@/lib/autolinks';
import { appUrl } from '@/lib/settings';
import { QUIZ, QUIZ_VERSION, gradeQuiz } from '@/lib/quiz';
import { socialsFromForm } from '@/lib/socials';
import { rulesWatched } from '@/lib/welcome';


/** Every onboarding action is for a creator who is still onboarding. A paused or active creator is sent away. */
async function requireOnboarding() {
  const ctx = await requirePartner({ allowOnboarding: true });
  if (ctx.partner.status !== 'onboarding') redirect('/app');
  return ctx;
}

async function patch(partnerId: string, obj: Record<string, unknown>) {
  // last_activity_at feeds the admin's onboarding progress view.
  await q(`update partners set onboarding = onboarding || $2::jsonb where id=$1`, [partnerId, JSON.stringify({ ...obj, last_activity_at: new Date().toISOString() })]);
  revalidatePath('/app/onboarding');
}

export async function signAgreement(fd: FormData) {
  const { partner } = await requireOnboarding();
  const name = String(fd.get('signature') ?? '').trim();
  if (name.length < 3 || fd.get('agree') !== 'on') redirect('/app/onboarding?error=sign');
  await patch(partner.id, { agreement: { signed_name: name.slice(0, 120), signed_at: new Date().toISOString(), ip_hash: await ipHashFromHeaders(), version: '2026-12' } });
}

export async function saveProfile(fd: FormData) {
  const { partner } = await requireOnboarding();
  const display = String(fd.get('display_name') ?? '').trim().slice(0, 60);
  if (display.length < 2) redirect('/app/onboarding?error=profile');
  await q(`update partners set display_name=$2, leaderboard_opt_in=$3, socials=$4 where id=$1`, [partner.id, display, fd.get('leaderboard') === 'on', JSON.stringify(socialsFromForm(fd))]);
  await patch(partner.id, { profile: { done_at: new Date().toISOString(), primary_platform: String(fd.get('platform') ?? '').slice(0, 40) } });
}

export async function confirmPayout() {
  const { partner } = await requireOnboarding();
  // We never store bank or card numbers. The hosted provider holds them; we only keep a status flag.
  await patch(partner.id, { payout: { status: process.env.PAYOUT_ONBOARDING_URL ? 'submitted' : 'requested', at: new Date().toISOString() } });
}

export async function confirmTax() {
  const { partner } = await requireOnboarding();
  await patch(partner.id, { tax: { status: process.env.TAX_FORM_URL ? 'submitted' : 'requested', at: new Date().toISOString() } });
}

export async function submitQuiz(fd: FormData) {
  const { partner } = await requireOnboarding();
  // The rules video gate is enforced here too: the server-timed watch must be recorded before the check counts.
  if (!rulesWatched((await one(`select onboarding from partners where id=$1`, [partner.id]))?.onboarding)) redirect('/app/onboarding?error=video');
  const picked = QUIZ.map((_, i) => { const v = fd.get(`q${i}`); return v == null || v === '' ? -1 : Number(v); });
  const { correct, passed } = gradeQuiz(picked);
  const firstTry = Math.max(0, Math.min(QUIZ.length, Number(fd.get('first_try') ?? correct) || 0));
  // Every attempt is kept for the admin record (answers, final score, first-try score), not only the passing one.
  const attempt = { at: new Date().toISOString(), score: correct, first_try: firstTry, answers: picked, version: QUIZ_VERSION };
  await q(`update partners set onboarding = jsonb_set(onboarding, '{quiz_attempts}', coalesce(onboarding->'quiz_attempts','[]'::jsonb) || $2::jsonb) where id=$1`, [partner.id, JSON.stringify([attempt])]);
  if (!passed) redirect(`/app/onboarding?quiz=${correct}`);
  await patch(partner.id, { quiz: { passed_at: attempt.at, score: correct, first_try: firstTry, answers: picked, version: QUIZ_VERSION } });
}

export async function finishOnboarding(fd: FormData) {
  const { partner } = await requireOnboarding();
  const p = await one(`select onboarding from partners where id=$1`, [partner.id]);
  const ob = p?.onboarding ?? {};
  if (!ob.agreement || !ob.profile || !ob.payout || !ob.tax || !ob.quiz) redirect('/app/onboarding?error=steps');
  const offers = fd.getAll('offers').map(String).slice(0, 10);
  // With no link-ready offer available to this creator (offers still being set up), finishing is allowed with zero picks
  // so onboarding never dead-ends; links are created automatically once an offer is ready.
  const ready = await asPartner(partner.id, (t) => t.query(`select id from partner_offer_catalog() where link_ready`));
  if (!offers.length && ready.length) redirect('/app/onboarding?error=offers');
  const readyIds = new Set(ready.map((r: any) => String(r.id)));
  if (offers.some((id) => !readyIds.has(id))) redirect('/app/onboarding?error=offers');
  const flipped = await q(`update partners set status='active', onboarding = onboarding || jsonb_build_object('completed_at', now(), 'picked_offers', $2::jsonb, 'last_activity_at', now())
    where id=$1 and status='onboarding' returning id`, [partner.id, JSON.stringify(offers)]);
  if (!flipped.length) redirect('/app');
  // Every accessible offer gets a main link + "Profile page" sub-link automatically; picked ones are their focus offers.
  for (const offerId of offers) await createLink(partner.id, offerId, null, 'Main link');
  const links = await ensureDefaultLinks(partner.id);
  const app = await one(`select id from applications where partner_id=$1`, [partner.id]);
  if (app) { await setStage(app.id, 'onboarded'); await setStage(app.id, 'active'); }
  if (!partner.is_demo) {
    const me = await one<{ slug: string }>(`select slug from partners where id=$1`, [partner.id]);
    const focus = (await q<{ id: string; name: string }>(`select id, name from offers where id = any($1::uuid[])`, [offers])).map((o) => o.name);
    const list = links.filter((l) => focus.includes(l.offer)).concat(links.filter((l) => !focus.includes(l.offer))).slice(0, 12)
      .map((l, i) => `${i + 1}. ${l.offer}: ${l.full}`).join('\n');
    await sendEmail('welcome_links', partner.email, { name: partner.display_name, creator_page: `${appUrl()}/c/${me?.slug ?? ''}`, links: list || 'Open your dashboard to copy your links.', count: String(links.length) }, partner.id).catch(() => undefined);
    await alertOwner(`${partner.display_name} finished onboarding`, `${partner.display_name} is active with ${links.length} offers linked (focus: ${focus.join(', ') || 'none yet: no offer was link-ready, set up their offers'}).`);
  }
  redirect('/app?welcome=1');
}
