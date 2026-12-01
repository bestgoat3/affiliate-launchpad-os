import Link from 'next/link';
import { Aurora, Logo, Field } from '@/components/ui';
import { brand } from '@/lib/settings';
import { login } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Log in' };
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
    <div className="grid min-h-screen place-items-center px-4">
      <Aurora dense />
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Logo name={b.name} /></div>
        <div className="card">
          <h1 className="text-xl font-semibold">Log in</h1>
          {sp.error && <p role="alert" className="mt-3 rounded-xl bg-[#fde2df] px-3 py-2 text-sm text-bad">{ERR[sp.error] ?? 'Could not log in.'}</p>}
          {google && <a href={`/api/auth/google?next=${encodeURIComponent(sp.next ?? '')}`} className="btn-ghost mt-5 w-full">Continue with Google</a>}
          <form action={login} className="mt-5 space-y-4">
            <input type="hidden" name="next" value={sp.next ?? ''} />
            <Field label="Email"><input className="input" type="email" name="email" required autoComplete="email" /></Field>
            <Field label="Password"><input className="input" type="password" name="password" required autoComplete="current-password" /></Field>
            <button className="btn-dark w-full">Log in</button>
          </form>
        </div>
        <p className="mt-6 text-center text-sm text-muted">Not a partner yet? <Link href="/apply" className="text-uv underline">See if you qualify</Link></p>
      </div>
    </div>
  );
}
