'use server';
import { safeNextPath } from '@/lib/safe-next';
import { redirect } from 'next/navigation';
import { headers, cookies } from 'next/headers';
import { one } from '@/lib/db';
import { verifyPassword, createSession, ipHashFromHeaders, SESSION_COOKIE } from '@/lib/auth';
import { requestPasswordReset, completePasswordReset } from '@/lib/password-reset';
import { rateLimit } from '@/lib/ratelimit';

export async function login(fd: FormData) {
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const pw = String(fd.get('password') ?? '');
  const next = String(fd.get('next') ?? '');
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0] ?? 'local';
  if (!rateLimit(`login:${ip}`, 10, 15 * 60_000) || !rateLimit(`login:${email}`, 8, 15 * 60_000)) redirect('/login?error=rate');
  const u = await one(`select id, role, password_hash from users where email=$1`, [email]);
  if (!u || !verifyPassword(pw, u.password_hash)) redirect('/login?error=invalid');
  await createSession(u.id);
  const safeNext = safeNextPath(next);
  redirect(u.role === 'partner' ? (safeNext ?? '/app') : '/login/2fa');
}

/** "Forgot password?": always lands on the same "If that email has an account..." screen. */
export async function forgotPassword(fd: FormData) {
  const email = String(fd.get('email') ?? '');
  await requestPasswordReset(email, await ipHashFromHeaders()).catch((e) => console.error('[password-reset] request failed', e));
  redirect('/login/forgot?sent=1');
}

/** Set a new password from a reset link, then send the user to log in with it. */
export async function resetPassword(fd: FormData) {
  const token = String(fd.get('token') ?? '').slice(0, 200);
  const ip = await ipHashFromHeaders();
  if (!rateLimit(`pwreset-set:${ip}`, 10, 15 * 60_000)) redirect(`/login/reset?token=${encodeURIComponent(token)}&error=rate`);
  const r = await completePasswordReset(token, String(fd.get('password') ?? ''), String(fd.get('confirm') ?? ''));
  if (!r.ok) redirect(`/login/reset?token=${encodeURIComponent(token)}&error=${r.error}`);
  // Sessions were revoked; drop this browser's cookie too so the next login starts clean.
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login?reset=1');
}
