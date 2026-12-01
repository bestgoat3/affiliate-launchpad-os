import { redirect } from 'next/navigation';
import { Aurora, Logo } from '@/components/ui';
import { one } from '@/lib/db';
import { brand } from '@/lib/settings';
import { availableSlots, liveBooking } from '@/lib/booking/service';
import SlotPicker from '@/components/SlotPicker';
import { bookSlot, cancelBooking } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Book your call', robots: { index: false } };

const ERR: Record<string, string> = {
  slot_taken: 'Someone just took that time. Please pick another one.',
  invalid_slot: 'That time is no longer available. Please pick another one.',
  not_bookable: 'This application is past the call step. Check your email for next steps.',
  rate: 'Too many attempts. Wait a few minutes and try again.',
};

export default async function Book({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const app = sp.t ? await one(`select id, name, email, phone, stage, resume_token from applications where resume_token=$1`, [sp.t]) : null;
  if (!app) redirect('/apply');
  const b = await brand();
  const current = await liveBooking(app.id);
  const { settings, slots } = await availableSlots(new Date(), current?.id);
  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-3xl items-center px-4"><Logo name={b.name} /></header>
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-4">
        <div className="label">{current ? 'Your call' : 'Application received · Final step'}</div>
        <h1 className="mt-3 text-[30px] font-semibold tracking-tight sm:text-[40px]">{current ? <>Need a <span className="pop">different time?</span></> : <>Book your call with <span className="pop">the partnerships team.</span></>}</h1>
        <p className="mt-3 max-w-2xl text-muted">{settings.slot_minutes} minutes on video. We&apos;ll look at your audience together, match you to the right offers, and answer your questions.</p>
        {sp.error && <p role="alert" className="mt-5 rounded-xl bg-[#fde2df] px-4 py-3 text-sm text-bad">{ERR[sp.error] ?? 'Something went wrong. Please try again.'}</p>}
        {sp.cancelled && <p role="status" className="mt-5 rounded-xl bg-aqua/50 px-4 py-3 text-sm">Your call is cancelled and removed from your calendar. Pick a new time whenever you&apos;re ready.</p>}
        <section className="glass mt-8 p-5 sm:p-7">
          <SlotPicker slots={slots.map((s) => s.start.toISOString())} minutes={settings.slot_minutes} token={app.resume_token} name={app.name} email={app.email}
            phone={app.phone ?? ''} current={current ? new Date(current.starts_at).toISOString() : null} action={bookSlot} />
        </section>
        {current && (
          <form action={cancelBooking} className="mt-5 text-center">
            <input type="hidden" name="t" value={app.resume_token} />
            <button className="text-sm text-muted underline hover:text-bad">Cancel my call instead</button>
          </form>
        )}
      </main>
    </div>
  );
}
