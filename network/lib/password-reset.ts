import { one, tx } from './db';
import { sha256, randomToken, hashPassword, passwordProblem, audit, type Role } from './auth';
import { rateLimit } from './ratelimit';
import { sendEmail } from './email';
import { appUrl } from './settings';

/** How long a reset link works. Shown in the email and on the page. */
export const RESET_MINUTES = 60;
/** What /login/forgot always says, whether or not the email has an account (no account enumeration). */
export const RESET_SENT_MESSAGE = "If that email has an account, we've sent a reset link. Check your inbox (and spam). The link works once and expires in 60 minutes.";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function resetUrl(token: string): string {
  return `${appUrl()}/login/reset?token=${encodeURIComponent(token)}`;
}

/** True when `link` is a reset link for this app (used before showing a link passed back in a URL). */
export function isResetUrl(link: string | undefined): link is string {
  return !!link && link.startsWith(`${appUrl()}/login/reset?token=`) && /^[\w%=?&:/.-]+$/.test(link);
}

/**
 * Make a new single-use reset link for a user. Earlier unused links for that user stop working.
 * Only the token's sha256 is stored; the raw token lives in the returned URL alone.
 */
export async function createResetToken(userId: string, createdBy: string | null = null): Promise<string> {
  const token = randomToken(32);
  await tx(async (t) => {
    await t.query(`update password_resets set used_at=now() where user_id=$1 and used_at is null`, [userId]);
    await t.query(`insert into password_resets(user_id, token_hash, expires_at, created_by) values ($1,$2, now() + interval '${RESET_MINUTES} minutes', $3)`,
      [userId, sha256(token), createdBy]);
  });
  return resetUrl(token);
}

/** Email the reset link to the user's address. */
export async function sendResetEmail(user: { id: string; email: string; name?: string | null }, url: string): Promise<void> {
  await sendEmail('password_reset', user.email, { url, name: user.name ?? '', minutes: String(RESET_MINUTES) }, user.id);
}

/**
 * The "Forgot password?" request. Never reveals whether the email has an account: the caller always shows
 * RESET_SENT_MESSAGE. Rate-limited per IP and per email; over the limit nothing is sent. Returns whether an email
 * went out (for tests and logs only, never for the page).
 */
export async function requestPasswordReset(emailRaw: string, ipKey: string): Promise<boolean> {
  const email = emailRaw.trim().toLowerCase().slice(0, 200);
  const ipOk = rateLimit(`pwreset:ip:${ipKey}`, 5, 15 * 60_000);
  if (!EMAIL_RE.test(email)) return false;
  const emailOk = rateLimit(`pwreset:email:${email}`, 3, 60 * 60_000);
  if (!ipOk || !emailOk) return false;
  const u = await one<{ id: string; email: string; name: string | null; role: string; removed: boolean }>(
    `select u.id, u.email, u.name, u.role, coalesce(p.status = 'removed', false) removed
     from users u left join partners p on p.user_id = u.id where u.email = $1`, [email]);
  // Removed partners cannot log in, so they get no link either (same message on the page).
  if (!u || u.removed) return false;
  const url = await createResetToken(u.id);
  await sendResetEmail(u, url);
  await audit({ id: u.id, email: u.email, name: u.name, role: u.role as Role }, 'password.reset_requested', u.id);
  return true;
}

/** The unused, unexpired reset row for this token, if any. */
export async function findValidReset(token: string): Promise<{ id: string; user_id: string; email: string } | null> {
  if (!token || token.length > 200) return null;
  return one(`select r.id, r.user_id, u.email from password_resets r join users u on u.id = r.user_id
    where r.token_hash=$1 and r.used_at is null and r.expires_at > now()`, [sha256(token)]);
}

export type ResetResult = { ok: true; userId: string } | { ok: false; error: 'invalid' | 'mismatch' | 'weak'; message?: string };

/**
 * Set a new password from a reset link. The link is consumed atomically (it can only ever work once), the
 * password is stored with the same scrypt hashing as sign-up, and every existing session for that user ends.
 * Two-factor is untouched: owner/admin accounts still need their code at the next login.
 */
export async function completePasswordReset(token: string, pw: string, confirm: string): Promise<ResetResult> {
  if (!(await findValidReset(token))) return { ok: false, error: 'invalid' };
  if (pw !== confirm) return { ok: false, error: 'mismatch' };
  const problem = passwordProblem(pw);
  if (problem) return { ok: false, error: 'weak', message: problem };
  const hash = hashPassword(pw);
  const userId = await tx(async (t) => {
    const r = await t.query(`update password_resets set used_at=now() where token_hash=$1 and used_at is null and expires_at > now() returning user_id`, [sha256(token)]);
    if (!r[0]) return null;
    await t.query(`update users set password_hash=$2 where id=$1`, [r[0].user_id, hash]);
    await t.query(`delete from sessions where user_id=$1`, [r[0].user_id]);
    await t.query(`update password_resets set used_at=now() where user_id=$1 and used_at is null`, [r[0].user_id]);
    return r[0].user_id as string;
  });
  if (!userId) return { ok: false, error: 'invalid' };
  const u = await one<{ id: string; email: string; name: string | null; role: Role }>(`select id, email, name, role from users where id=$1`, [userId]);
  await audit(u, 'password.reset', userId);
  return { ok: true, userId };
}
