import Link from 'next/link';
import { Aurora, Logo } from '@/components/ui';
import { brand } from '@/lib/settings';
import { one } from '@/lib/db';
import { liveBooking, getBookingSettings, invitePayload } from '@/lib/booking/service';
import { googleCalendarUrl } from '@/lib/booking/ics';
import { fmtInTz, isValidTz } from '@/lib/booking/tz';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'You are all set', robots: { index: false } };

export default async function Booked({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const b = await brand();
  const app = sp.t ? await one(`select * from applications where resume_token=$1`, [sp.t]) : null;
  const booking = app ? await liveBooking(app.id) : null;
  let details: { when: string; gcal: string; meeting: string } | null = null;
  if (app && booking) {
    const s = await getBookingSettings();
    const p = await invitePayload(app, booking, s, 'PUBLISH', false);
    const tz = booking.attendee_tz && isValidTz(booking.attendee_tz) ? booking.attendee_tz : s.timezone;
    details = { when: fmtInTz(p.start, tz), gcal: googleCalendarUrl({ start: p.start, end: p.end, title: p.summary, details: p.description, location: p.meeting || undefined }), meeting: p.meeting };
  }
  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <Aurora dense />
      <div className="card w-full max-w-lg text-center">
        <div className="flex justify-center"><Logo name={b.name} /></div>
        {details ? (
          <>
            <div className="label mt-6">{sp.moved ? 'Call moved' : 'Call booked'}</div>
            <h1 className="mt-2 text-[28px] font-semibold tracking-tight">You&apos;re <span className="pop">all set.</span></h1>
            <p className="num mt-4 text-lg font-semibold" data-testid="booked-time">{details.when}</p>
            <p className="mt-1 text-sm text-muted">{details.meeting ? <>Join: <a className="text-uv underline" href={details.meeting}>{details.meeting}</a></> : "Video call. We'll send the link before the call."}</p>
            <p className="mt-4 text-muted">A calendar invite is on its way to your inbox. It adds itself to your calendar.</p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <a className="btn-primary" href={details.gcal} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>
              <a className="btn-ghost" href={`/apply/book/ics?t=${encodeURIComponent(sp.t!)}`}>Download .ics</a>
            </div>
            <Link href={`/apply/book?t=${encodeURIComponent(sp.t!)}`} className="mt-5 inline-block text-sm text-muted underline">Reschedule or cancel</Link>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-[28px] font-semibold tracking-tight">{sp.verified ? 'Email confirmed.' : <>You&apos;re <span className="pop">all set.</span></>}</h1>
            <p className="mt-3 text-muted">We review every application by hand. After your call you&apos;ll hear from us by email. If you&apos;re approved, you&apos;ll get a private link to set up your account.</p>
            <Link href="/" className="btn-ghost mt-6">Back to home</Link>
          </>
        )}
      </div>
    </div>
  );
}
