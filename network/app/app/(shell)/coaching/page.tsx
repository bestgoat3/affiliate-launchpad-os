import Link from '@/components/AppLink';
import { requirePartner } from '@/lib/auth';
import { one } from '@/lib/db';
import { fmt } from '@/lib/money';
import { sourceLabel } from '@/components/SourceIcon';
import { creatorExperience } from '@/lib/welcome';
import { coachingSlots, coachingStats, liveCoaching, COACHING_PLATFORMS } from '@/lib/coaching';
import { fmtInTz } from '@/lib/booking/tz';
import SlotPicker from '@/components/flows/SlotPicker';
import { Header, Panel } from '@/components/partner/Kit';
import { saveQuestionnaire, bookCoachingSlot, cancelCoachingCall } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Growth call' };

const ERR: Record<string, string> = {
  goal: 'Tell us your main goal so we can prepare.', slot_taken: 'That time was just taken. Pick another one.', invalid_slot: 'That time is no longer available.',
  questionnaire: 'Answer the questions first.', not_active: 'Coaching opens once your account is active.', disabled: 'Coaching calls are paused right now.', rate: 'Too many attempts. Try again in a bit.',
};

export default async function Coaching({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { partner } = await requirePartner();
  const cx = await creatorExperience();
  const [live, stats, me] = await Promise.all([
    liveCoaching(partner.id), coachingStats(partner.id),
    one<{ onboarding: any; display_name: string; email: string }>(`select onboarding, display_name, email from partners where id=$1`, [partner.id]),
  ]);
  const draft = me?.onboarding?.xp?.coaching_draft ?? null;
  const step = live && !sp.step ? 'booked' : sp.step === '2' && draft?.goal ? 'pick' : 'questions';
  const { settings, slots } = step === 'pick' ? await coachingSlots(new Date(), live?.id) : { settings: null, slots: [] };

  return (
    <>
      <Header eyebrow="1:1 coaching" title="Book a growth call." pop="5X your revenue." sub={`A ${cx.coaching_slot_minutes}-minute call with the team. We look at your real numbers and leave you with a plan for the next 30 days.`} />
      {sp.error && <p role="alert" className="mb-5 rounded-xl bg-[#fde2df] px-4 py-3 text-sm text-bad">{ERR[sp.error] ?? 'Please try again.'}</p>}
      {sp.cancelled && <p role="status" className="mb-5 rounded-xl bg-peach/60 px-4 py-3 text-sm">Your call is cancelled. Book a new time whenever you’re ready.</p>}
      {!cx.coaching_enabled ? (
        <Panel><p className="text-muted">Coaching calls are paused right now. Check back soon.</p></Panel>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.5fr_1fr]">
          <Panel title={step === 'booked' ? 'Your call' : step === 'pick' ? '2 · Pick a time' : '1 · Tell us where you are'}>
            {step === 'booked' && live && (
              <div className="space-y-4" data-testid="coaching-booked">
                {sp.booked && <p role="status" className="rounded-xl bg-aqua/50 px-4 py-3 text-sm font-medium">{sp.booked === 'moved' ? 'Moved. The updated invite is on its way.' : 'Booked. The calendar invite is on its way to your inbox.'}</p>}
                <div className="rounded-[20px] bg-ink p-5 text-pearl">
                  <div className="text-[11px] font-semibold uppercase tracking-label text-pearl/55">Growth call</div>
                  <div className="mt-1 text-[22px] font-semibold tracking-[-0.02em]">{fmtInTz(new Date(live.starts_at), live.attendee_tz || 'America/Los_Angeles')}</div>
                  <p className="mt-1 text-sm text-pearl/65">{cx.coaching_slot_minutes} minutes · video call. The link is in your calendar invite.</p>
                </div>
                <p className="text-sm text-muted">Before the call: have your last 3 posts and your Stats page open. We’ll build your plan from them.</p>
                <div className="flex flex-wrap gap-2">
                  <Link href="/app/coaching?step=2" className="btn-ghost btn-sm min-h-[44px]">Reschedule</Link>
                  <form action={cancelCoachingCall}><button className="btn-ghost btn-sm min-h-[44px] text-bad">Cancel call</button></form>
                </div>
              </div>
            )}
            {step === 'questions' && (
              <form action={saveQuestionnaire} className="space-y-4" data-testid="coaching-questions">
                <label className="block text-sm"><span className="label">Your main goal for the next 30 days</span>
                  <textarea name="goal" required minLength={3} maxLength={600} defaultValue={draft?.goal ?? ''} className="input mt-1.5 min-h-[90px] py-2.5" placeholder="e.g. Get my first 10 conversions on ZenBusiness from TikTok" /></label>
                <label className="block text-sm"><span className="label">Monthly earnings target</span>
                  <input name="monthly_target" maxLength={40} defaultValue={draft?.monthly_target ?? ''} className="input mt-1.5" placeholder="e.g. $2,000" inputMode="decimal" /></label>
                <fieldset><legend className="label mb-2">Where you post</legend>
                  <div className="flex flex-wrap gap-2">{COACHING_PLATFORMS.map((p) => (
                    <label key={p} className="cursor-pointer rounded-full border border-line/12 bg-card/80 px-3.5 py-2 text-[13.5px] has-[:checked]:border-uv has-[:checked]:bg-iris/30">
                      <input type="checkbox" name="platforms" value={p} defaultChecked={draft?.platforms?.includes(p)} className="sr-only" />{p}</label>
                  ))}</div>
                </fieldset>
                <label className="block text-sm"><span className="label">What’s holding you back?</span>
                  <textarea name="blockers" maxLength={800} defaultValue={draft?.blockers ?? ''} className="input mt-1.5 min-h-[80px] py-2.5" placeholder="e.g. Not sure which hook to use, low views on stories" /></label>
                <button className="btn-primary h-12 w-full sm:w-auto sm:px-8">Continue to times</button>
              </form>
            )}
            {step === 'pick' && settings && (
              <div data-testid="coaching-slots">
                <SlotPicker slots={slots.map((s) => s.start.toISOString())} minutes={settings.slot_minutes} token="coaching" name={me?.display_name ?? ''} email={me?.email ?? ''} phone={live?.phone ?? ''}
                  current={live ? new Date(live.starts_at).toISOString() : null} action={bookCoachingSlot} />
                <Link href="/app/coaching?step=1" className="mt-4 inline-block text-sm text-muted underline underline-offset-4">Edit my answers</Link>
              </div>
            )}
          </Panel>
          <Panel title="Your last 30 days" className="bg-gradient-to-br from-card/70 to-iris/20">
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[['Clicks', String(stats.clicks)], ['Conversions', String(stats.conversions)], ['Net', fmt(stats.net_cents)]].map(([l, v]) => (
                <div key={l} className="min-w-0 rounded-2xl bg-card/70 px-2 py-3"><dt className="label truncate">{l === 'Conversions' ? <><span className="sm:hidden">Sales</span><span className="hidden sm:inline">Conversions</span></> : l}</dt><dd className={`num mt-1 font-semibold tracking-tight ${v.length > 8 ? 'text-[15px] sm:text-[20px]' : 'text-[20px]'}`}>{v}</dd></div>
              ))}
            </dl>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li>Top offer: <b className="text-fg">{stats.top_offer ?? '—'}</b></li>
              <li>Top source: <b className="text-fg">{stats.top_source ? sourceLabel(stats.top_source) : '—'}</b></li>
            </ul>
            <p className="mt-4 text-[13px] text-muted">These numbers are shared with the team for your call so we can skip the basics and go straight to your plan.</p>
          </Panel>
        </div>
      )}
    </>
  );
}
