import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Aurora, Logo } from '@/components/ui';
import { one } from '@/lib/db';
import { brand, getSetting, appUrl } from '@/lib/settings';
import CalendlyEmbed from '@/components/CalendlyEmbed';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Book your call' };

export default async function Book({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const app = sp.t ? await one(`select id, name, email, stage, resume_token from applications where resume_token=$1`, [sp.t]) : null;
  if (!app) redirect('/apply');
  const b = await brand();
  const booking = await getSetting<string>('booking_url');
  let src = '';
  if (booking) {
    const u = new URL(booking);
    if (/calendly\.com$/.test(u.hostname)) {
    u.searchParams.set('name', app.name);
    u.searchParams.set('email', app.email);
    u.searchParams.set('utm_source', 'application');
    u.searchParams.set('utm_content', app.id); // ties the booking back to this application via webhook
    u.searchParams.set('hide_gdpr_banner', '1');
    u.searchParams.set('embed_type', 'Inline');
    u.searchParams.set('embed_domain', new URL(appUrl()).host);
    } // Google Calendar appointment pages take no prefill params.
    src = u.toString();
  }
  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-4xl items-center px-4"><Logo name={b.name} /></header>
      <main className="mx-auto max-w-4xl px-4 pb-20 pt-4">
        <div className="label">Application received · Final step</div>
        <h1 className="mt-3 text-[30px] font-semibold tracking-tight sm:text-[40px]">Book your call with <span className="pop">the partnerships team.</span></h1>
        <p className="mt-3 max-w-2xl text-muted">15 minutes. We&apos;ll look at your audience together, match you to the right offers, and answer your questions. Your name and email are already filled in.</p>
        <div className="glass mt-8 overflow-hidden">
          {src ? <CalendlyEmbed src={src} appId={app.id} token={app.resume_token} />
            : <div className="p-10 text-center text-muted">Booking is not set up yet. We will email you to schedule your call.</div>}
        </div>
        <p className="mt-6 text-sm text-muted">Booked already? <Link href="/apply/booked" className="text-uv underline">You&apos;re all set</Link>. We&apos;ll email reminders before your call.</p>
      </main>
    </div>
  );
}
