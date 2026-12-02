import Link from '@/components/AppLink';
import { Field } from '@/components/ui';
import { brand } from '@/lib/settings';
import { FlowFrame, FlowCard, Alert, TextLink } from '@/components/flows/Flow';
import SubmitButton from '@/components/flows/SubmitButton';
import { IconLock } from '@/components/flows/Icons';
import { RESET_SENT_MESSAGE } from '@/lib/password-reset';
import { forgotPassword } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reset your password', robots: { index: false } };

export default async function ForgotPassword({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const b = await brand();
  const sent = sp.sent === '1';
  return (
    <FlowFrame brandName={b.name} width="sm" right={<Link href="/login" className="inline-flex min-h-[44px] items-center px-1 font-medium text-uv hover:underline">Log in</Link>}>
      <div className="flow-rise text-center">
        <div className="label">Password help</div>
        <h1 className="mt-3 text-balance text-[34px] font-semibold leading-tight tracking-[-0.025em] sm:text-[40px]">
          {sent ? <>Check your <span className="pop">inbox.</span></> : <>Forgot your <span className="pop">password?</span></>}
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-pretty text-muted">
          {sent ? 'The email comes from the partnerships team and can take a minute to arrive.' : "It happens. Enter the email you log in with and we'll send you a link to choose a new one."}
        </p>
      </div>
      {sent ? (
        <>
          <Alert tone="success">{RESET_SENT_MESSAGE}</Alert>
          <FlowCard className="flow-rise-2 mt-6">
            <Link href="/login" className="btn-dark h-12 w-full text-[15.5px]">Back to login</Link>
            <p className="mt-5 text-center text-sm text-muted">No email after a few minutes? <TextLink href="/login/forgot">Try again</TextLink></p>
          </FlowCard>
        </>
      ) : (
        <FlowCard className="flow-rise-2 mt-8">
          <form action={forgotPassword} className="space-y-5">
            <Field label="Email"><input className="input" type="email" name="email" required maxLength={200} autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" autoFocus /></Field>
            <SubmitButton className="btn-dark h-12 w-full text-[15.5px]" arrow={false} pendingText="Sending…">Send reset link</SubmitButton>
          </form>
          <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[12px] text-muted"><IconLock size={13} />The link works once and expires in 60 minutes.</p>
        </FlowCard>
      )}
      <p className="mt-6 text-center text-sm text-muted">Remembered it? <Link href="/login" className="font-medium text-uv underline underline-offset-4">Log in</Link></p>
    </FlowFrame>
  );
}
