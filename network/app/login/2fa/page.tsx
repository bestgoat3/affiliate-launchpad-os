import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { Aurora, Logo, Field } from '@/components/ui';
import { one, q } from '@/lib/db';
import { currentUser, sessionMfaOk } from '@/lib/auth';
import { brand } from '@/lib/settings';
import { newTotpSecret, otpauthUrl } from '@/lib/totp';
import { verify2fa } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Two-step verification' };

const ERR: Record<string, string> = { code: 'That code did not work. Check the time on your phone and try the newest code.', rate: 'Too many attempts. Wait 15 minutes.' };

export default async function TwoFactor({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await currentUser();
  if (!u) redirect('/login?next=/admin');
  if (u.role === 'partner') redirect('/app');
  if (await sessionMfaOk()) redirect('/admin');
  const b = await brand();
  const row = await one<{ totp_secret: string | null; totp_pending: string | null }>(`select totp_secret, totp_pending from users where id=$1`, [u.id]);
  let qr = '';
  let secret = '';
  if (!row?.totp_secret) {
    secret = row?.totp_pending ?? newTotpSecret();
    if (!row?.totp_pending) await q(`update users set totp_pending=$2 where id=$1`, [u.id, secret]);
    qr = await QRCode.toDataURL(otpauthUrl(secret, u.email, `${b.name} Admin`), { margin: 1, width: 220, color: { dark: '#0E0B1A', light: '#FFFFFF' } });
  }
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <Aurora dense />
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Logo name={b.name} /></div>
        <div className="card">
          <div className="label">Admin security</div>
          <h1 className="mt-2 text-xl font-semibold">{qr ? 'Set up two-step verification' : 'Enter your code'}</h1>
          {sp.error && <p role="alert" className="mt-3 rounded-xl bg-[#fde2df] px-3 py-2 text-sm text-bad">{ERR[sp.error] ?? 'Could not verify.'}</p>}
          {qr ? (
            <>
              <p className="mt-3 text-sm text-muted">Scan this with Google Authenticator, 1Password, or Authy. Then enter the 6-digit code. This is required once for every admin account.</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="Authenticator QR code" width={220} height={220} className="mx-auto mt-5 rounded-xl border border-line/10" />
              <p className="mt-3 break-all text-center font-mono text-xs text-muted">Can&apos;t scan? Key: {secret}</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted">Open your authenticator app and enter the current code for {b.name} Admin.</p>
          )}
          <form action={verify2fa} className="mt-5 space-y-4">
            <Field label="6-digit code"><input className="input font-mono tracking-[0.3em]" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus /></Field>
            <button className="btn-dark w-full">Verify</button>
          </form>
        </div>
      </div>
    </div>
  );
}
