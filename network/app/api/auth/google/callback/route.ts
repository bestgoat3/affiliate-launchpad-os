import { absUrl } from '@/lib/abs-url';
import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { one, q } from '@/lib/db';
import { createSession } from '@/lib/auth';
import { acceptInvite } from '@/lib/vetting';
import { appUrl } from '@/lib/settings';
import { prepareInviteAccount } from '@/lib/invite-onboarding';

export async function GET(req: NextRequest) {
  const fail = (e = 'google') => NextResponse.redirect(absUrl(`/login?error=${e}`, req));
  const c = await cookies();
  const saved = JSON.parse(c.get('g_oauth')?.value ?? '{}');
  c.delete('g_oauth');
  if (!saved.state || saved.state !== req.nextUrl.searchParams.get('state')) return fail();
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: req.nextUrl.searchParams.get('code') ?? '', client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${appUrl()}/api/auth/google/callback`, grant_type: 'authorization_code' }),
  });
  const tok: any = await tokenRes.json().catch(() => ({}));
  if (!tok.access_token) return fail();
  const info: any = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${tok.access_token}` } })).json();
  if (!info.email || !info.email_verified || !info.sub) return fail();
  let user = await one(`select id, role from users where google_sub=$1 or lower(email)=lower($2)`, [info.sub, info.email]);
  if (!user && saved.invite) {
    // Same gate as the password path: all guided steps answered, and the merged profile (application prefill) saved first.
    const ready = await prepareInviteAccount(String(saved.invite));
    if (!ready.ok) return NextResponse.redirect(absUrl(ready.redirect, req));
    try { await acceptInvite(saved.invite, { email: info.email, googleSub: info.sub, displayName: info.name ?? info.email.split('@')[0] }); }
    catch { return fail('google'); }
    user = await one(`select id, role from users where google_sub=$1`, [info.sub]);
  }
  if (!user) return fail('no-invite'); // no account can be created without a valid invite
  await q(`update users set google_sub=coalesce(google_sub,$2) where id=$1`, [user.id, info.sub]);
  await createSession(user.id);
  return NextResponse.redirect(absUrl(user.role === 'partner' ? '/app' : '/admin', req));
}
