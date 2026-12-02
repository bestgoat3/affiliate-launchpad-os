import Link from '@/components/AppLink';
import { Field } from '@/components/ui';
import { brand } from '@/lib/settings';
import { FlowFrame, FlowCard, Alert } from '@/components/flows/Flow';
import SubmitButton from '@/components/flows/SubmitButton';
import { IconLock } from '@/components/flows/Icons';
import { login } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Partner login', description: 'Log in to your creator dashboard: tracked links, live clicks, earnings and payouts.' };
const ERR: Record<string, string> = {
  invalid: 'That email and password do not match.', rate: 'Too many attempts. Wait 15 minutes and try again.',
  'no-partner': 'No partner account found.', removed: 'This account is no longer active.', google: 'Google sign-in did not work for this account.',
  'no-invite': 'Accounts are invite-only. Apply first, and we will email you an invite if you are approved.',
};

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const b = await brand();
  const google = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return (
    <FlowFrame brandName={b.name} width="sm" right={<Link href="/apply" className="inline-flex min-h-[44px] items-center px-1 font-medium text-uv hover:underline">Apply now</Link>}>
      <div className="flow-rise text-center">
        <div className="label">Partner login</div>
        <h1 className="mt-3 text-[34px] font-semibold leading-tight tracking-[-0.025em] sm:text-[40px]">Welcome <span className="pop">back.</span></h1>
        <p className="mt-2 text-muted">Your links, clicks and earnings, all in one place.</p>
      </div>
      {sp.reset === '1' && !sp.error && <Alert tone="success">Your password is changed and you&apos;ve been logged out everywhere. Log in with your new password.</Alert>}
      {sp.error && <Alert>{ERR[sp.error] ?? 'Could not log in.'}</Alert>}
      <FlowCard className="flow-rise-2 mt-8">
        {google && (
          <>
            <a href={`/api/auth/google?next=${encodeURIComponent(sp.next ?? '')}`} className="btn-ghost h-12 w-full">Continue with Google</a>
            <div className="my-5 flex items-center gap-3 text-[12px] text-muted"><span className="h-px flex-1 bg-line/10" />or<span className="h-px flex-1 bg-line/10" /></div>
          </>
        )}
        <form action={login} className="space-y-5">
          <input type="hidden" name="next" value={sp.next ?? ''} />
          <Field label="Email"><input className="input" type="email" name="email" required autoComplete="email" placeholder="you@example.com" /></Field>
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label htmlFor="login-password" className="text-sm font-medium">Password</label>
              <Link href="/login/forgot" className="-my-3 inline-flex min-h-[44px] items-center text-[13px] font-medium text-uv underline-offset-4 hover:underline">Forgot password?</Link>
            </div>
            <input id="login-password" className="input" type="password" name="password" required autoComplete="current-password" />
          </div>
          <SubmitButton className="btn-dark h-12 w-full text-[15.5px]" arrow={false} pendingText="Logging in…">Log in</SubmitButton>
        </form>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[12px] text-muted"><IconLock size={13} />Encrypted connection · admin accounts use two-step verification</p>
      </FlowCard>
      <p className="mt-6 text-center text-sm text-muted">Not a partner yet? <Link href="/apply" className="font-medium text-uv underline underline-offset-4">Apply now</Link></p>
    </FlowFrame>
  );
}
