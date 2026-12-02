import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { q, one } from './db';

export const SESSION_COOKIE = 'cn_session';
const SESSION_DAYS = 30;

export type Role = 'owner' | 'admin' | 'partner';
export interface SessionUser { id: string; email: string; name: string | null; role: Role }
export interface PartnerRow { id: string; slug: string; display_name: string; status: string; tier: string; onboarding: any; email: string; is_demo: boolean }

export function sha256(s: string): string { return crypto.createHash('sha256').update(s).digest('hex'); }
export function randomToken(bytes = 32): string { return crypto.randomBytes(bytes).toString('base64url'); }

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
export function verifyPassword(pw: string, stored: string | null): boolean {
  if (!stored) return false;
  const [alg, s, k] = stored.split('$');
  if (alg !== 'scrypt' || !s || !k) return false;
  const key = crypto.scryptSync(pw, Buffer.from(s, 'base64'), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(k, 'base64');
  return want.length === key.length && crypto.timingSafeEqual(key, want);
}
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return 'Use at least 10 characters.';
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number.';
  return null;
}

export async function createSession(userId: string): Promise<void> {
  const token = randomToken();
  // Owner/admin sessions start unverified: /login/2fa must accept a TOTP code before admin pages open.
  const u = await one<{ role: Role }>(`select role from users where id=$1`, [userId]);
  const mfaOk = u?.role === 'partner';
  await q(`insert into sessions(id, user_id, expires_at, mfa_ok) values ($1,$2, now() + interval '${SESSION_DAYS} days', $3)`, [sha256(token), userId, mfaOk]);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession(): Promise<void> {
  const c = await cookies();
  const t = c.get(SESSION_COOKIE)?.value;
  if (t) await q(`delete from sessions where id=$1`, [sha256(t)]);
  c.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<SessionUser | null> {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!t) return null;
  return one<SessionUser>(`select u.id, u.email, u.name, u.role from sessions s join users u on u.id=s.user_id where s.id=$1 and s.expires_at > now()`, [sha256(t)]);
}

export async function requireAdmin(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect('/login?next=/admin');
  if (u.role !== 'owner' && u.role !== 'admin') redirect('/app');
  if (!(await sessionMfaOk())) redirect('/login/2fa');
  return u;
}

/** Route-handler variant of requireAdmin: the owner/admin user when signed in with two-factor done, else null (caller returns 403). */
export async function adminForRoute(): Promise<SessionUser | null> {
  const u = await currentUser();
  if (!u || (u.role !== 'owner' && u.role !== 'admin')) return null;
  return (await sessionMfaOk()) ? u : null;
}

/** For partner route handlers: the signed-in user if they are a partner, or staff with a two-factor session. */
export async function portalUser(): Promise<SessionUser | null> {
  const u = await currentUser();
  if (!u) return null;
  if (u.role === 'partner') return u;
  return (await sessionMfaOk()) ? u : null;
}

/** True when this session passed two-factor (always true for partner sessions). */
export async function sessionMfaOk(): Promise<boolean> {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!t) return false;
  const r = await one<{ mfa_ok: boolean }>(`select mfa_ok from sessions where id=$1 and expires_at > now()`, [sha256(t)]);
  return !!r?.mfa_ok;
}

export async function markSessionMfaOk(): Promise<void> {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  if (t) await q(`update sessions set mfa_ok=true where id=$1`, [sha256(t)]);
}

export async function requirePartner(opts: { allowOnboarding?: boolean } = {}): Promise<{ user: SessionUser; partner: PartnerRow }> {
  const u = await currentUser();
  if (!u) redirect('/login?next=/app');
  const staff = u.role !== 'partner';
  // Owners/admins may also hold their own creator account ("My creator portal"); it needs the same two-factor session as admin.
  if (staff && !(await sessionMfaOk())) redirect('/login/2fa');
  const p = await one<PartnerRow>(`select id, slug, display_name, status, tier, onboarding, email, is_demo from partners where user_id=$1`, [u.id]);
  if (!p) redirect(staff ? '/admin/my-portal' : '/login?error=no-partner');
  if (p.status === 'removed') redirect('/login?error=removed');
  if (!opts.allowOnboarding && p.status === 'onboarding') redirect('/app/onboarding');
  return { user: u, partner: p };
}

export async function ipHashFromHeaders(): Promise<string> {
  const h = await headers();
  const ip = (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? '').trim();
  return sha256((process.env.IP_HASH_SALT ?? 'dev-salt') + ':' + ip).slice(0, 32);
}

export async function audit(actor: SessionUser | null, action: string, target = '', detail: Record<string, unknown> = {}): Promise<void> {
  await q(`insert into audit_log(actor_id, actor_email, action, target, detail) values ($1,$2,$3,$4,$5)`,
    [actor?.id ?? null, actor?.email ?? 'system', action, target, JSON.stringify(detail)]);
}
