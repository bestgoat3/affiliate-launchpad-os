import Link from 'next/link';
import { Aurora, Logo } from '@/components/ui';
import { brand } from '@/lib/settings';

export const metadata = { title: 'You are all set' };
export default async function Booked({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const b = await brand();
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <Aurora dense />
      <div className="card max-w-lg text-center">
        <div className="flex justify-center"><Logo name={b.name} /></div>
        <h1 className="mt-6 text-[28px] font-semibold tracking-tight">{sp.verified ? 'Email confirmed.' : <>You&apos;re <span className="pop">all set.</span></>}</h1>
        <p className="mt-3 text-muted">We review every application by hand. After your call you&apos;ll hear from us by email. If you&apos;re approved, you&apos;ll get a private link to set up your account.</p>
        <Link href="/" className="btn-ghost mt-6">Back to home</Link>
      </div>
    </div>
  );
}
