'use server';
import { redirect } from 'next/navigation';
import { acceptInvite } from '@/lib/vetting';
import { createSession, passwordProblem } from '@/lib/auth';

export async function setupAccount(fd: FormData) {
  const token = String(fd.get('token') ?? '');
  const email = String(fd.get('email') ?? '').trim();
  const displayName = String(fd.get('display_name') ?? '').trim().slice(0, 60);
  const pw = String(fd.get('password') ?? '');
  const problem = passwordProblem(pw);
  if (problem) redirect(`/invite/${token}?error=${encodeURIComponent(problem)}`);
  if (pw !== String(fd.get('password2') ?? '')) redirect(`/invite/${token}?error=${encodeURIComponent('Passwords do not match.')}`);
  if (displayName.length < 2) redirect(`/invite/${token}?error=${encodeURIComponent('Add a display name.')}`);
  let userId: string;
  try { userId = (await acceptInvite(token, { email, password: pw, displayName })).userId; }
  catch (e: any) { redirect(`/invite/${token}?error=${encodeURIComponent(e.message)}`); }
  await createSession(userId);
  redirect('/app/onboarding');
}
