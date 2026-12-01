import Link from '@/components/AppLink';
import { brand } from '@/lib/settings';
import { one } from '@/lib/db';
import { liveBooking, getBookingSettings, invitePayload } from '@/lib/booking/service';
import { googleCalendarUrl } from '@/lib/booking/ics';
import { fmtInTz, isValidTz } from '@/lib/booking/tz';
import { FlowFrame, FlowCard } from '@/components/flows/Flow';
import { IconCheck, IconCalendar, IconVideo, IconPerson, IconLink } from '@/components/flows/Icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'You are all set', robots: { index: false } };

const NEXT = [
  { Icon: IconVideo, t: 'Your call', b: 'We look at your audience together and match you to offers that fit.' },
  { Icon: IconPerson, t: 'Decision by email', b: 'Every application is reviewed by a person. You hear back after the call.' },
  { Icon: IconLink, t: 'Your links go live', b: 'Approved creators set up their account and get tracked links in minutes.' },
];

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
    <FlowFrame brandName={b.name} width="sm">
      <FlowCard className="flow-rise text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-uv text-white shadow-[0_0_0_8px_rgb(91_46_255/0.12),0_20px_40px_-16px_rgb(91_46_255/.6)]"><IconCheck size={26} /></span>
        {details ? (
          <>
            <div className="label mt-6">{sp.moved ? 'Call moved' : 'Call booked'}</div>
            <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.02em]">You&apos;re <span className="pop">all set.</span></h1>
            <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-line/10 bg-card/70 p-4 text-left">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink text-pearl"><IconCalendar size={18} /></span>
                <div>
                  <p className="num text-[16px] font-semibold leading-snug" data-testid="booked-time">{details.when}</p>
                  <p className="mt-0.5 text-[13px] text-muted">{details.meeting ? <>Join: <a className="text-uv underline" href={details.meeting}>{details.meeting}</a></> : "Video call. We'll send the link before the call."}</p>
                </div>
              </div>
            </div>
            <p className="mt-5 text-[14.5px] text-muted">A calendar invite is on its way to your inbox. It adds itself to your calendar.</p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <a className="btn-primary h-12" href={details.gcal} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>
              <a className="btn-ghost h-12" href={`/apply/book/ics?t=${encodeURIComponent(sp.t!)}`}>Download .ics</a>
            </div>
            <Link href={`/apply/book?t=${encodeURIComponent(sp.t!)}`} className="mt-5 inline-block text-sm text-muted underline underline-offset-4 hover:text-fg">Reschedule or cancel</Link>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-[30px] font-semibold tracking-[-0.02em]">{sp.verified ? 'Email confirmed.' : <>You&apos;re <span className="pop">all set.</span></>}</h1>
            <p className="mt-3 text-muted">We review every application by hand. After your call you&apos;ll hear from us by email. If you&apos;re approved, you&apos;ll get a private link to set up your account.</p>
            <Link href="/" className="btn-ghost mt-6">Back to home</Link>
          </>
        )}
      </FlowCard>
      <section className="flow-rise-2 mt-8" aria-label="What happens next">
        <div className="label text-center">What happens next</div>
        <ol className="mt-4 space-y-3">
          {NEXT.map(({ Icon, t, b: body }, i) => (
            <li key={t} className="flex items-start gap-3 rounded-2xl border border-line/[0.08] bg-card/50 p-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line/10 bg-card text-uv"><Icon size={17} /></span>
              <div><div className="text-[14px] font-semibold"><span className="num mr-1.5 text-muted">0{i + 1}</span>{t}</div><p className="text-[13px] leading-snug text-muted">{body}</p></div>
            </li>
          ))}
        </ol>
      </section>
    </FlowFrame>
  );
}
