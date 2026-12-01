import Link from 'next/link';
import { Aurora, Logo, Field } from '@/components/ui';
import { brand } from '@/lib/settings';
import { checkInvite } from '@/lib/vetting';
import { setupAccount } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Set up your account', robots: { index: false } };

const WHY: Record<string, string> = {
  invalid: 'This invite link is not valid.', expired: 'This invite has expired.', revoked: 'This invite was replaced or cancelled.', used: 'This invite has already been used.',
};

export default async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string>> }) {
  const { token } = await params;
  const sp = await searchParams;
  const b = await brand();
  const chk = await checkInvite(token);
  const google = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <Aurora dense />
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo name={b.name} /></div>
        {!chk.ok ? (
          <div className="card text-center">
            <h1 className="text-xl font-semibold">{WHY[chk.reason]}</h1>
            <p className="mt-2 text-sm text-muted">{chk.reason === 'used' ? 'Log in with the account you created.' : 'Ask the partnerships team to send you a new invite.'}</p>
            <div className="mt-5 flex justify-center gap-2">
              {chk.reason === 'used' ? <Link href="/login" className="btn-dark">Log in</Link> : <Link href="/invite/resend" className="btn-ghost">Request a new invite</Link>}
            </div>
          </div>
        ) : (
          <div className="card">
            <div className="label">Private invite</div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">Welcome, <span className="pop">{chk.invite.name || 'partner'}.</span></h1>
            <p className="mt-2 text-sm text-muted">Set up your login. This invite only works for <b>{chk.invite.email}</b> and expires {new Date(chk.invite.expires_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}.</p>
            {sp.error && <p role="alert" className="mt-4 rounded-xl bg-[#fde2df] px-3 py-2 text-sm text-bad">{sp.error}</p>}
            {google && <a href={`/api/auth/google?invite=${token}`} className="btn-ghost mt-5 w-full">Continue with Google</a>}
            <form action={setupAccount} className="mt-5 space-y-4">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="email" value={chk.invite.email} />
              <Field label="Display name" hint="Shown on your links and the opt-in leaderboard."><input className="input" name="display_name" defaultValue={chk.invite.name} required /></Field>
              <Field label="Password" hint="At least 10 characters with a number."><input className="input" type="password" name="password" required minLength={10} autoComplete="new-password" /></Field>
              <Field label="Confirm password"><input className="input" type="password" name="password2" required autoComplete="new-password" /></Field>
              <button className="btn-primary w-full">Create my account</button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
