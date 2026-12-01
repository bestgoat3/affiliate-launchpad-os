import { Aurora, Logo, Field } from '@/components/ui';
import { brand } from '@/lib/settings';
import { alertOwner } from '@/lib/email';
import { rateLimit } from '@/lib/ratelimit';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Request a new invite' };

async function request(fd: FormData) {
  'use server';
  const email = String(fd.get('email') ?? '').trim().slice(0, 200);
  if (email && rateLimit(`resend:${email}`, 2, 3600_000)) await alertOwner('Invite resend requested', `${email} asked for a new invite link. Resend it from Admin -> Applications.`);
  redirect('/invite/resend?sent=1');
}

export default async function Resend({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const b = await brand();
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <Aurora dense />
      <div className="card w-full max-w-sm">
        <Logo name={b.name} />
        <h1 className="mt-6 text-xl font-semibold">Request a new invite</h1>
        {sp.sent ? <p className="mt-3 text-sm text-muted">Thanks. The partnerships team will send a fresh link to your email.</p> : (
          <form action={request} className="mt-4 space-y-4">
            <Field label="Your email"><input className="input" type="email" name="email" defaultValue={sp.email ?? ''} required /></Field>
            <button className="btn-dark w-full">Request link</button>
          </form>
        )}
      </div>
    </div>
  );
}
