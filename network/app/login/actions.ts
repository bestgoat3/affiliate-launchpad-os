'use server';
import { safeNextPath } from '@/lib/safe-next';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { one } from '@/lib/db';
import { verifyPassword, createSession } from '@/lib/auth';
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
