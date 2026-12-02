import { absUrl } from '@/lib/abs-url';
import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { randomToken } from '@/lib/auth';
import { appUrl } from '@/lib/settings';
import { prepareInviteAccount } from '@/lib/invite-onboarding';

// Starts Google OAuth. Only enabled when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are set.
export async function GET(req: NextRequest) {
  if (!process.env.GOOGLE_CLIENT_ID) return NextResponse.redirect(absUrl('/login?error=google', req));
  const state = randomToken(16);
  const invite = req.nextUrl.searchParams.get('invite') ?? '';
  // From an invite, Google is only the last (account) step: unanswered guided steps come first.
  if (invite) { const ready = await prepareInviteAccount(invite); if (!ready.ok) return NextResponse.redirect(absUrl(ready.redirect, req)); }
  (await cookies()).set('g_oauth', JSON.stringify({ state, invite }), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 600, path: '/' });
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID);
  u.searchParams.set('redirect_uri', `${appUrl()}/api/auth/google/callback`);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', 'openid email profile');
  u.searchParams.set('state', state);
  u.searchParams.set('prompt', 'select_account');
  return NextResponse.redirect(u);
}
