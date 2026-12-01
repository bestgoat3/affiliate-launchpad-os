import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { brand } from '@/lib/settings';
import { availableSlots, liveBooking } from '@/lib/booking/service';
import SlotPicker from '@/components/flows/SlotPicker';
import { FlowFrame, FlowHeading, Alert, FlowCard } from '@/components/flows/Flow';
import { IconClock, IconVideo, IconSpark } from '@/components/flows/Icons';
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
  const first = String(app.name ?? '').split(' ')[0];
  return (
    <FlowFrame brandName={b.name} width="lg">
      {!current && (
        <div className="mb-8 flex items-center gap-3 text-[13px]" aria-label="Application progress">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 font-semibold text-pearl">Application received</span>
          <span className="h-px flex-1 bg-gradient-to-r from-uv/50 to-line/10" aria-hidden />
          <span className="font-semibold text-uv">Final step</span>
        </div>
      )}
      <FlowHeading eyebrow={current ? 'Your call' : `Nice work${first ? `, ${first}` : ''}`}
        sub={current ? 'Pick a new time below. Your old invite is replaced automatically.' : 'A short video call to look at your audience together, match you to the right offers, and answer your questions. No pitch, no pressure.'}>
        {current ? <>Need a <span className="pop">different time?</span></> : <>Book your call with <span className="pop">the partnerships team.</span></>}
      </FlowHeading>
      <ul className="flow-rise-2 mt-6 flex flex-wrap gap-2 text-[13px]">
        <li className="chip gap-1.5 py-1.5"><IconClock size={14} />{settings.slot_minutes} minutes</li>
        <li className="chip gap-1.5 py-1.5"><IconVideo size={14} />Video call</li>
        <li className="chip gap-1.5 py-1.5"><IconSpark size={14} />Calendar invite sent instantly</li>
      </ul>
      {sp.error && <Alert>{ERR[sp.error] ?? 'Something went wrong. Please try again.'}</Alert>}
      {sp.cancelled && <Alert tone="success">Your call is cancelled and removed from your calendar. Pick a new time whenever you&apos;re ready.</Alert>}
      <FlowCard className="flow-rise-3 mt-8">
        <SlotPicker slots={slots.map((s) => s.start.toISOString())} minutes={settings.slot_minutes} token={app.resume_token} name={app.name} email={app.email}
          phone={app.phone ?? ''} current={current ? new Date(current.starts_at).toISOString() : null} action={bookSlot} />
      </FlowCard>
      {current && (
        <form action={cancelBooking} className="mt-6 text-center">
          <input type="hidden" name="t" value={app.resume_token} />
          <button className="text-sm text-muted underline underline-offset-4 hover:text-bad">Cancel my call instead</button>
        </form>
      )}
    </FlowFrame>
  );
}
