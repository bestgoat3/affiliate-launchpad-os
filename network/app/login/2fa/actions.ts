'use server';
import { redirect } from 'next/navigation';
import { one, q } from '@/lib/db';
import { currentUser, markSessionMfaOk, audit } from '@/lib/auth';
import { verifyTotp } from '@/lib/totp';
import { rateLimit } from '@/lib/ratelimit';

export async function verify2fa(fd: FormData) {
  const u = await currentUser();
  if (!u || u.role === 'partner') redirect('/login');
  if (!rateLimit(`2fa:${u.id}`, 6, 15 * 60_000)) redirect('/login/2fa?error=rate');
  const row = await one<{ totp_secret: string | null; totp_pending: string | null }>(`select totp_secret, totp_pending from users where id=$1`, [u.id]);
  const code = String(fd.get('code') ?? '');
  if (row?.totp_secret) {
    if (!verifyTotp(row.totp_secret, code)) redirect('/login/2fa?error=code');
  } else {
    // Enrollment: the pending secret becomes active only after a correct code proves the app is set up.
    if (!row?.totp_pending || !verifyTotp(row.totp_pending, code)) redirect('/login/2fa?error=code');
    await q(`update users set totp_secret=totp_pending, totp_pending=null where id=$1`, [u.id]);
    await audit(u, '2fa.enrolled', u.email);
  }
  await markSessionMfaOk();
  redirect('/admin');
}
