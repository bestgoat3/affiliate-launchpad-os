'use server';
import { redirect } from 'next/navigation';
import { acceptInvite, checkInvite } from '@/lib/vetting';
import { createSession, passwordProblem } from '@/lib/auth';
import { readStep, missing, STEPS, type StepId } from '@/lib/creator-profile';
import { inviteContext, saveInviteProfile, mergeProfile } from '@/lib/invite-onboarding';
import { saveAvatar } from '@/lib/avatars';
import { rateLimit } from '@/lib/ratelimit';

const back = (token: string, step: string, error?: string) => `/invite/${token}?step=${step}${error ? `&error=${encodeURIComponent(error)}` : ''}`;

/** Validate and save one onboarding step, then go to the next unanswered one. */
export async function saveStep(fd: FormData) {
  const token = String(fd.get('token') ?? '');
  const step = String(fd.get('step') ?? '') as StepId;
  if (!rateLimit(`step:${token}`, 120, 3600_000)) redirect(back(token, step, 'Too many attempts. Try again in a few minutes.'));
  const { chk, profile, verticals } = await inviteContext(token);
  if (!chk.ok) redirect(`/invite/${token}`);
  const patch = readStep(step, fd, verticals);
  const merged = mergeProfile(profile, patch);
  if (step === 'socials') merged.socials = patch.socials; // removing a platform must stick
  await saveInviteProfile(chk.invite.id, { ...merged }, step);
  const gaps = missing(step, merged);
  if (gaps.length) redirect(back(token, step, `Add your ${gaps.join(', ')}.`));
  const i = STEPS.findIndex((s) => s.id === step);
  const next = STEPS.slice(i + 1).find((s) => s.id === 'account' || missing(s.id, merged).length) ?? STEPS[STEPS.length - 1];
  redirect(back(token, next.id));
}

export async function uploadPhoto(fd: FormData) {
  const token = String(fd.get('token') ?? '');
  const chk = await checkInvite(token);
  if (!chk.ok) redirect(`/invite/${token}`);
  if (fd.get('skip') === '1') {
    await saveInviteProfile(chk.invite.id, { photo: 'skipped' }, 'photo');
    redirect(back(token, 'account'));
  }
  if (!rateLimit(`photo:${token}`, 20, 3600_000)) redirect(back(token, 'photo', 'Too many uploads. Try again later.'));
  const err = await saveAvatar(`invite:${chk.invite.id}`, fd.get('photo') as File | null);
  if (err) redirect(back(token, 'photo', { empty: 'Choose a photo, or skip this step.', too_big: 'That photo is over 2 MB. Pick a smaller one.', not_image: 'Use a JPG, PNG, or WebP image.' }[err]));
  await saveInviteProfile(chk.invite.id, { photo: 'uploaded' }, 'photo');
  redirect(back(token, 'account'));
}

export async function setupAccount(fd: FormData) {
  const token = String(fd.get('token') ?? '');
  const { chk, profile } = await inviteContext(token);
  if (!chk.ok) redirect(`/invite/${token}`);
  const firstGap = STEPS.find((s) => s.id !== 'account' && missing(s.id, profile).length);
  if (firstGap) redirect(back(token, firstGap.id, 'Finish this step first.'));
  const pw = String(fd.get('password') ?? '');
  const problem = passwordProblem(pw);
  if (problem) redirect(back(token, 'account', problem));
  if (pw !== String(fd.get('password2') ?? '')) redirect(back(token, 'account', 'Passwords do not match.'));
  // Persist the merged answers (application prefill included) so they move to the partner.
  await saveInviteProfile(chk.invite.id, profile, 'account');
  let userId: string;
  try { userId = (await acceptInvite(token, { email: chk.invite.email, password: pw, displayName: profile.display_name ?? chk.invite.name })).userId; }
  catch (e: any) { redirect(back(token, 'account', e.message)); }
  await createSession(userId);
  redirect('/app/onboarding');
}
