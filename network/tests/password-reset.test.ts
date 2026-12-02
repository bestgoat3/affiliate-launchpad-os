import { vi, describe, it, expect, beforeEach } from 'vitest';

process.env.PGLITE_DIR = 'memory';
delete process.env.DATABASE_URL;
delete process.env.RESEND_API_KEY;

// A tiny cookie jar so admin server actions can run as a signed-in admin (or as nobody).
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined), set: (k: string, v: string) => { jar.set(k, v); }, delete: (k: string) => { jar.delete(k); } }),
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.9' }),
}));

import { q, one, asPartner } from '../lib/db';
import { hashPassword, verifyPassword, sha256, randomToken, SESSION_COOKIE } from '../lib/auth';
import { requestPasswordReset, createResetToken, findValidReset, completePasswordReset, RESET_SENT_MESSAGE } from '../lib/password-reset';
import { forgotPassword } from '../app/login/actions';
import { resetPartnerPassword } from '../app/admin/actions';

let n = 0;
async function makeUser(role: 'partner' | 'owner' = 'partner') {
  n++;
  const email = `reset${n}-${Date.now()}@example.com`;
  const u = (await q(`insert into users(email, role, password_hash) values ($1,$2,$3) returning id, email`, [email, role, hashPassword('oldpassword1')]))[0];
  const p = role === 'partner'
    ? (await q(`insert into partners(user_id, slug, display_name, email, status) values ($1,$2,'Reset Test',$3,'active') returning id`, [u.id, `reset${n}x${Date.now() % 100000}`, email]))[0]
    : null;
  return { userId: u.id as string, email: u.email as string, partnerId: p?.id as string | undefined };
}
async function session(userId: string, mfa = true) {
  const t = randomToken();
  await q(`insert into sessions(id, user_id, expires_at, mfa_ok) values ($1,$2, now() + interval '1 day', $3)`, [sha256(t), userId, mfa]);
  return t;
}
const resetEmails = (to: string) => q(`select html, status from emails where template='password_reset' and to_email=$1`, [to]);
const tokenFrom = (url: string) => new URL(url).searchParams.get('token')!;
async function redirectOf(p: Promise<unknown>): Promise<string> {
  try { await p; } catch (e: any) { if (String(e?.digest ?? '').startsWith('NEXT_REDIRECT')) return e.digest.split(';')[2]; throw e; }
  throw new Error('expected a redirect');
}

describe('password reset', () => {
  beforeEach(() => jar.clear());

  it('unknown email: same message, no email, no token', async () => {
    const before = (await one(`select count(*)::int n from password_resets`))!.n;
    expect(await requestPasswordReset('nobody-here@example.com', 'ip-a')).toBe(false);
    expect(await resetEmails('nobody-here@example.com')).toHaveLength(0);
    expect((await one(`select count(*)::int n from password_resets`))!.n).toBe(before);
    // The page action lands on the same screen either way.
    const fdUnknown = new FormData(); fdUnknown.set('email', 'ghost@example.com');
    const u = await makeUser();
    const fdKnown = new FormData(); fdKnown.set('email', u.email);
    expect(await redirectOf(forgotPassword(fdUnknown))).toBe('/login/forgot?sent=1');
    expect(await redirectOf(forgotPassword(fdKnown))).toBe('/login/forgot?sent=1');
    expect(RESET_SENT_MESSAGE).toMatch(/If that email has an account/);
  });

  it('known email: branded email logged with a working link; only the hash is stored', async () => {
    const u = await makeUser();
    expect(await requestPasswordReset(u.email.toUpperCase(), 'ip-b')).toBe(true);
    const mails = await resetEmails(u.email);
    expect(mails).toHaveLength(1);
    expect(mails[0].status).toBe('logged');
    const link = String(mails[0].html).match(/href="([^"]*\/login\/reset\?token=[^"]+)"/)?.[1].replace(/&amp;/g, '&');
    expect(link).toBeTruthy();
    expect(mails[0].html).toContain('Choose a new password');
    const token = tokenFrom(link!);
    const row = await one(`select token_hash, expires_at - created_at as ttl from password_resets where user_id=$1 and used_at is null`, [u.userId]);
    expect(row!.token_hash).toBe(sha256(token));
    expect(JSON.stringify(await q(`select * from password_resets where user_id=$1`, [u.userId]))).not.toContain(token);
    expect(await findValidReset(token)).toMatchObject({ user_id: u.userId });
  });

  it('owner accounts can reset too (2FA is untouched)', async () => {
    const o = await makeUser('owner');
    await q(`update users set totp_secret='JBSWY3DPEHPK3PXP' where id=$1`, [o.userId]);
    expect(await requestPasswordReset(o.email, 'ip-c')).toBe(true);
    const url = await createResetToken(o.userId);
    const r = await completePasswordReset(tokenFrom(url), 'brandnewpass9', 'brandnewpass9');
    expect(r.ok).toBe(true);
    const row = await one(`select totp_secret, password_hash from users where id=$1`, [o.userId]);
    expect(row!.totp_secret).toBe('JBSWY3DPEHPK3PXP');
    expect(verifyPassword('brandnewpass9', row!.password_hash)).toBe(true);
  });

  it('rate-limits per email: the 4th request in an hour sends nothing', async () => {
    const u = await makeUser();
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await requestPasswordReset(u.email, `ip-d${i}`));
    expect(results).toEqual([true, true, true, false]);
    expect(await resetEmails(u.email)).toHaveLength(3);
  });

  it('rate-limits per IP', async () => {
    const results = [];
    for (let i = 0; i < 6; i++) { const u = await makeUser(); results.push(await requestPasswordReset(u.email, 'ip-same')); }
    expect(results.filter(Boolean)).toHaveLength(5);
  });

  it('a new link replaces older ones; a link works once; wrong and expired tokens fail; sessions are revoked', async () => {
    const u = await makeUser();
    const first = tokenFrom(await createResetToken(u.userId));
    const second = tokenFrom(await createResetToken(u.userId));
    expect(await findValidReset(first)).toBeNull();
    expect(await completePasswordReset(first, 'newpassword12', 'newpassword12')).toEqual({ ok: false, error: 'invalid' });

    expect(await completePasswordReset('not-a-real-token', 'newpassword12', 'newpassword12')).toEqual({ ok: false, error: 'invalid' });
    expect(await completePasswordReset(second, 'newpassword12', 'different123')).toEqual({ ok: false, error: 'mismatch' });
    expect((await completePasswordReset(second, 'short1', 'short1')).ok).toBe(false);
    expect((await completePasswordReset(second, 'onlyletterspw', 'onlyletterspw')).ok).toBe(false);
    // Failed attempts don't burn the link.
    expect(await findValidReset(second)).not.toBeNull();

    await session(u.userId); await session(u.userId);
    expect((await one(`select count(*)::int n from sessions where user_id=$1`, [u.userId]))!.n).toBe(2);
    expect(await completePasswordReset(second, 'newpassword12', 'newpassword12')).toEqual({ ok: true, userId: u.userId });
    expect((await one(`select count(*)::int n from sessions where user_id=$1`, [u.userId]))!.n).toBe(0);
    const pw = (await one(`select password_hash from users where id=$1`, [u.userId]))!.password_hash;
    expect(verifyPassword('newpassword12', pw)).toBe(true);
    expect(verifyPassword('oldpassword1', pw)).toBe(false);
    // Second use fails.
    expect(await completePasswordReset(second, 'another12345', 'another12345')).toEqual({ ok: false, error: 'invalid' });
    expect(verifyPassword('newpassword12', (await one(`select password_hash from users where id=$1`, [u.userId]))!.password_hash)).toBe(true);
    expect(await one(`select 1 from audit_log where action='password.reset' and target=$1`, [u.userId])).not.toBeNull();

    const third = tokenFrom(await createResetToken(u.userId));
    await q(`update password_resets set expires_at = now() - interval '1 minute' where token_hash=$1`, [sha256(third)]);
    expect(await findValidReset(third)).toBeNull();
    expect(await completePasswordReset(third, 'expired12345', 'expired12345')).toEqual({ ok: false, error: 'invalid' });
  });

  it('removed partners get no link', async () => {
    const u = await makeUser();
    await q(`update partners set status='removed' where id=$1`, [u.partnerId]);
    expect(await requestPasswordReset(u.email, 'ip-e')).toBe(false);
    expect(await resetEmails(u.email)).toHaveLength(0);
  });

  it('admin reset: requires a signed-in admin with two-factor; emails the partner and shows the link once', async () => {
    const target = await makeUser();
    const fd = () => { const f = new FormData(); f.set('id', target.partnerId!); return f; };
    const count = async () => (await one(`select count(*)::int n from password_resets where user_id=$1`, [target.userId]))!.n;

    // Nobody signed in.
    expect(await redirectOf(resetPartnerPassword(fd()))).toMatch(/^\/login/);
    // A partner session.
    const other = await makeUser();
    jar.set(SESSION_COOKIE, await session(other.userId));
    expect(await redirectOf(resetPartnerPassword(fd()))).toBe('/app');
    // An owner who has not passed two-factor yet.
    const owner = await makeUser('owner');
    jar.set(SESSION_COOKIE, await session(owner.userId, false));
    expect(await redirectOf(resetPartnerPassword(fd()))).toBe('/login/2fa');
    expect(await count()).toBe(0);

    // A verified owner.
    jar.set(SESSION_COOKIE, await session(owner.userId, true));
    const to = await redirectOf(resetPartnerPassword(fd()));
    expect(to).toMatch(new RegExp(`^/admin/partners/${target.partnerId}\\?pwreset=sent&pwreset_link=`));
    const link = decodeURIComponent(to.match(/pwreset_link=([^&#]+)/)![1]);
    expect(await resetEmails(target.email)).toHaveLength(1);
    expect((await resetEmails(target.email))[0].html).toContain(tokenFrom(link));
    expect(await findValidReset(tokenFrom(link))).toMatchObject({ user_id: target.userId });
    expect(await one(`select created_by from password_resets where token_hash=$1`, [sha256(tokenFrom(link))])).toEqual({ created_by: owner.userId });
    expect(await one(`select actor_id from audit_log where action='partner.password_reset' and target=$1`, [target.partnerId])).toEqual({ actor_id: owner.userId });
  });

  it('partners cannot read password_resets', async () => {
    const u = await makeUser();
    await createResetToken(u.userId);
    await expect(asPartner(u.partnerId!, (t) => t.query(`select * from password_resets`))).rejects.toThrow(/permission denied/);
    await expect(asPartner(u.partnerId!, (t) => t.query(`select token_hash from password_resets where user_id=$1`, [u.userId]))).rejects.toThrow(/permission denied/);
  });
});
