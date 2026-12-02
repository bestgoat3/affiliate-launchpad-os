import Link from '@/components/AppLink';
import { Field } from '@/components/ui';
import { brand } from '@/lib/settings';
import { FlowFrame, FlowCard, Alert } from '@/components/flows/Flow';
import SubmitButton from '@/components/flows/SubmitButton';
import { IconLock } from '@/components/flows/Icons';
import { findValidReset } from '@/lib/password-reset';
import { resetPassword } from '../actions';

export const dynamic = 'force-dynamic';
// The token is in the URL: never send it to another site in a Referer header, and keep the page out of search.
export const metadata = { title: 'Choose a new password', robots: { index: false }, referrer: 'no-referrer' as const };

const ERR: Record<string, string> = {
  mismatch: "The two passwords don't match. Type the same password in both boxes.",
  weak: 'Use at least 10 characters, with letters and at least one number.',
  rate: 'Too many attempts. Wait 15 minutes and try again.',
};

/** Shows the account's email with the middle hidden (j•••@example.com). */
function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!domain) return email;
  return `${user.slice(0, 1)}${'•'.repeat(Math.max(2, Math.min(6, user.length - 1)))}@${domain}`;
}

export default async function ResetPassword({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const b = await brand();
  const token = String(sp.token ?? '');
  const reset = await findValidReset(token);
  return (
    <FlowFrame brandName={b.name} width="sm" right={<Link href="/login" className="inline-flex min-h-[44px] items-center px-1 font-medium text-uv hover:underline">Log in</Link>}>
      {reset ? (
        <>
          <div className="flow-rise text-center">
            <div className="label">Password help</div>
            <h1 className="mt-3 text-balance text-[34px] font-semibold leading-tight tracking-[-0.025em] sm:text-[40px]">Choose a new <span className="pop">password.</span></h1>
            <p className="mx-auto mt-2 max-w-sm text-pretty text-muted">For <span className="font-medium text-fg">{maskEmail(reset.email)}</span>. You&apos;ll be logged out on every device, then you can log in with the new one.</p>
          </div>
          {sp.error && <Alert>{ERR[sp.error] ?? 'That did not work. Try again.'}</Alert>}
          <FlowCard className="flow-rise-2 mt-8">
            <form action={resetPassword} className="space-y-5">
              <input type="hidden" name="token" value={token} />
              {/* Lets password managers save the new password against the right account. */}
              <input type="email" name="username" value={reset.email} autoComplete="username" readOnly hidden />
              <Field label="New password" hint="At least 10 characters, with letters and a number.">
                <input className="input" type="password" name="password" required minLength={10} maxLength={200} autoComplete="new-password" autoFocus />
              </Field>
              <Field label="Type it again">
                <input className="input" type="password" name="confirm" required minLength={10} maxLength={200} autoComplete="new-password" />
              </Field>
              <SubmitButton className="btn-dark h-12 w-full text-[15.5px]" arrow={false} pendingText="Saving…">Save new password</SubmitButton>
            </form>
            <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[12px] text-muted"><IconLock size={13} />Admin accounts still need their two-step code at login.</p>
          </FlowCard>
        </>
      ) : (
        <>
          <div className="flow-rise text-center">
            <div className="label">Password help</div>
            <h1 className="mt-3 text-balance text-[34px] font-semibold leading-tight tracking-[-0.025em] sm:text-[40px]">This link has <span className="pop">expired.</span></h1>
            <p className="mx-auto mt-2 max-w-sm text-pretty text-muted">Reset links work once and only for 60 minutes. A newer link also replaces older ones. Ask for a fresh link and use the newest email.</p>
          </div>
          <FlowCard className="flow-rise-2 mt-8">
            <Link href="/login/forgot" className="btn-dark h-12 w-full text-[15.5px]">Send me a new link</Link>
            <p className="mt-5 text-center text-sm text-muted">Already changed it? <Link href="/login" className="font-medium text-uv underline underline-offset-4">Log in</Link></p>
          </FlowCard>
        </>
      )}
    </FlowFrame>
  );
}
