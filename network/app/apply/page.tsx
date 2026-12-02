import Link from '@/components/AppLink';
import { Field } from '@/components/ui';
import { one } from '@/lib/db';
import { brand, cohortStatus } from '@/lib/settings';
import { FlowFrame, FlowHeading, Stepper, Alert, FlowCard, TextLink } from '@/components/flows/Flow';
import TrustAside from '@/components/flows/TrustAside';
import SubmitButton from '@/components/flows/SubmitButton';
import { startApplication, saveStep } from './actions';

export const dynamic = 'force-dynamic';
const APPLY_DESC = 'Apply to join the creator partner network. About 3 minutes.';
export const metadata = {
  title: 'Apply', description: APPLY_DESC, alternates: { canonical: '/apply' },
  openGraph: { title: 'Apply to Noblevant', description: APPLY_DESC, url: '/apply', siteName: 'Noblevant', type: 'website', images: [{ url: '/og.png', width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image', title: 'Apply to Noblevant', description: APPLY_DESC, images: ['/og.png'] },
};

const STEPS = ['About you', 'Your channels', 'Your audience', 'Experience', 'Why you'];
const LEFT = ['About 3 minutes', 'About 2 minutes left', 'About 2 minutes left', 'About 1 minute left', 'Almost done'];
const ERR: Record<string, string> = {
  fields: 'A couple of fields need another look. Check your name, a real email address and a phone number.',
  socials: 'Add at least one social profile so we can see your audience.',
  agree: 'Please tick every agreement to continue.',
  expired: 'That application link has expired. Start again below. It only takes a minute.',
  rate: 'Too many attempts from this connection. Please try again in an hour.',
};
const PLATFORMS = ['TikTok', 'Instagram', 'YouTube', 'Facebook', 'X', 'Newsletter', 'Podcast', 'Other'];
const STYLES = ['Lives', 'Short-form video', 'Long-form video', 'Stories', 'Email list', 'Paid ads', 'Blog / SEO'];
const OFFER_TYPES = ['Business formation', 'Business banking', 'Savings / banking', 'Loans', 'Debt relief', 'Insurance', 'Investing'];

const TITLES: React.ReactNode[] = [
  <>Let&apos;s get you <span className="pop">started.</span></>,
  <>Where do you <span className="pop">post?</span></>,
  <>Who is your <span className="pop">audience?</span></>,
  <>Your <span className="pop">experience.</span></>,
  <>Last step: <span className="pop">why you?</span></>,
];
const SUBS = [
  'Tell us who you are. We use this to reach you about your application, nothing else.',
  'Add the profiles you post on most. Rough numbers are fine; we look at them together on the call.',
  'This is how we match you to offers your audience actually wants.',
  'No experience needed. This just helps us set you up the right way.',
  'A few sentences in your own words, then you pick a time for a short call.',
];

function Choice({ name, value, checked }: { name: string; value: string; checked: boolean }) {
  return (
    <label className="flow-choice">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} />
      <span className="flow-tick" aria-hidden><svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="#fff" strokeWidth="1.6"><path d="m1.5 4.2 1.7 1.6L6.5 2.3" /></svg></span>
      {value}
    </label>
  );
}

export default async function Apply({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const b = await brand();
  const cohort = await cohortStatus();
  const app = sp.t ? await one(`select * from applications where resume_token=$1`, [sp.t]) : null;
  const step = app ? Math.min(5, Math.max(2, Number(sp.step) || 2)) : 1;
  const a = app?.answers ?? {};
  const full = cohort.filled >= cohort.cap;
  const left = Math.max(0, cohort.cap - cohort.filled);
  const spotsLine = full ? 'The founding cohort is full. New applications join the waitlist in order.' : `Founding cohort: ${left} of ${cohort.cap} spots open.`;

  return (
    <FlowFrame brandName={b.name} right={<TextLink href="/login">Partner login</TextLink>} aside={<TrustAside spotsLine={spotsLine} />}>
      <Stepper steps={STEPS} current={step} note={LEFT[step - 1]} />
      <FlowHeading eyebrow={step === 1 ? 'Creator application' : STEPS[step - 1]} sub={SUBS[step - 1]}>{TITLES[step - 1]}</FlowHeading>
      {full && step === 1 && <Alert tone="info">The founding cohort is full right now. Apply anyway and you&apos;ll be first in line when a spot opens.</Alert>}
      {sp.error && <Alert>{ERR[sp.error] ?? 'Something went wrong. Please try again.'}</Alert>}

      <FlowCard className="flow-rise-2 mt-8">
        {step === 1 ? (
          <form action={startApplication} className="space-y-5">
            <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
            <input type="hidden" name="code" value={sp.code ?? ''} />
            <Field label="Full name"><input className="input" name="name" required autoComplete="name" placeholder="Jordan Rivers" /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Email"><input className="input" type="email" name="email" required autoComplete="email" placeholder="you@example.com" /></Field>
              <Field label="Phone"><input className="input" type="tel" name="phone" required autoComplete="tel" placeholder="(555) 123-4567" /></Field>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Country"><input className="input" name="country" required defaultValue="United States" autoComplete="country-name" /></Field>
              <Field label="State / region"><input className="input" name="state" autoComplete="address-level1" placeholder="California" /></Field>
            </div>
            <SubmitButton className="btn-primary h-12 w-full text-[15.5px]">Continue</SubmitButton>
            <p className="text-center text-[12.5px] text-muted">Your answers save as you go. We&apos;ll email you a link to confirm your address.</p>
          </form>
        ) : (
          <form action={saveStep} className="space-y-6">
            <input type="hidden" name="t" value={sp.t} />
            <input type="hidden" name="step" value={step} />
            {step === 2 && (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => {
                  const s = (a.socials ?? [])[i] ?? {};
                  return (
                    <div key={i} className="rounded-2xl border border-line/10 bg-card/50 p-3 sm:p-4">
                      <div className="mb-2 flex items-center justify-between text-[12px] text-muted"><span className="font-semibold uppercase tracking-label">Profile {i + 1}</span>{i === 0 && <span>Required</span>}</div>
                      <div className="grid gap-2 sm:grid-cols-[1fr_1.5fr]">
                        <select name={`platform_${i}`} className="input" defaultValue={s.platform ?? PLATFORMS[i]} aria-label={`Profile ${i + 1} platform`}>{PLATFORMS.map((p) => <option key={p}>{p}</option>)}</select>
                        <input name={`handle_${i}`} className="input" placeholder="@handle or profile link" defaultValue={s.handle ?? ''} aria-label={`Profile ${i + 1} handle`} />
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <input name={`followers_${i}`} className="input" inputMode="numeric" placeholder="Followers" defaultValue={s.followers ?? ''} aria-label={`Profile ${i + 1} followers`} />
                        <input name={`views_${i}`} className="input" inputMode="numeric" placeholder="Avg views per post" defaultValue={s.avg_views ?? ''} aria-label={`Profile ${i + 1} average views`} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {step === 3 && (
              <>
                <Field label="Your niche" hint="e.g. personal finance, small business, side hustles, real estate"><input className="input" name="niche" defaultValue={a.niche ?? ''} required /></Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Audience age range"><input className="input" name="audience_age" placeholder="25-44" defaultValue={a.audience_age ?? ''} /></Field>
                  <Field label="Audience location"><input className="input" name="audience_location" placeholder="Mostly US" defaultValue={a.audience_location ?? ''} /></Field>
                </div>
                <Field label="Audience interests"><input className="input" name="interests" placeholder="Saving, starting a business, credit" defaultValue={a.interests ?? ''} /></Field>
                <fieldset><legend className="mb-3 text-sm font-medium">Content you make <span className="font-normal text-muted">· pick all that apply</span></legend>
                  <div className="flex flex-wrap gap-2">{STYLES.map((s) => <Choice key={s} name="content_styles" value={s} checked={(a.content_styles ?? []).includes(s)} />)}</div>
                </fieldset>
              </>
            )}
            {step === 4 && (
              <>
                <Field label="Affiliate experience">
                  <select name="experience" className="input" defaultValue={a.experience ?? 'None yet'}>{['None yet', 'Some (a few programs)', 'Advanced (years, consistent income)'].map((x) => <option key={x}>{x}</option>)}</select>
                </Field>
                <Field label="Networks or programs you've used"><input className="input" name="networks_used" defaultValue={a.networks_used ?? ''} placeholder="Impact, Amazon, ClickBank..." /></Field>
                <fieldset><legend className="mb-3 text-sm font-medium">Offers that fit your audience</legend>
                  <div className="flex flex-wrap gap-2">{OFFER_TYPES.map((s) => <Choice key={s} name="offer_types" value={s} checked={(a.offer_types ?? []).includes(s)} />)}</div>
                </fieldset>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Hours per week you'll commit"><input className="input" type="number" min={0} max={80} name="hours_per_week" defaultValue={a.hours_per_week ?? ''} required placeholder="5" /></Field>
                  <Field label="Your 90-day income goal"><input className="input" name="goal_90d" defaultValue={a.goal_90d ?? ''} placeholder="$2,000" /></Field>
                </div>
              </>
            )}
            {step === 5 && (
              <>
                <Field label="Why you?" hint="2-3 sentences. What do you teach, and why does your audience trust you?"><textarea className="input min-h-[132px] py-3 leading-relaxed" name="why" required defaultValue={a.why ?? ''} /></Field>
                <fieldset className="space-y-2.5 text-[14px]">
                  <legend className="mb-3 text-sm font-medium">Partner standards</legend>
                  {[
                    ['ftc', 'I will clearly disclose my commission in every post, as FTC rules require.'],
                    ['no_fake_traffic', 'I will not use fake, bot, or incentivized traffic (no paying people to sign up).'],
                    ['no_misleading', 'I will not make misleading claims, such as guaranteed approval or income.'],
                    ['terms', 'I agree to the Partner Terms and Privacy Policy.'],
                  ].map(([n, l]) => <label key={n} className="flow-agree"><input type="checkbox" name={n} required /><span>{l}</span></label>)}
                </fieldset>
                <p className="text-[12.5px] text-muted">Read the <Link className="underline underline-offset-2" href="/legal/partner-terms" target="_blank">Partner Terms</Link> and <Link className="underline underline-offset-2" href="/legal/privacy" target="_blank">Privacy Policy</Link>.</p>
              </>
            )}
            <div className="flex gap-3 border-t border-line/[0.07] pt-6">
              {step > 2 && <Link href={`/apply?t=${sp.t}&step=${step - 1}`} className="btn-ghost h-12 px-6">Back</Link>}
              <SubmitButton className="btn-primary h-12 flex-1 text-[15.5px]" pendingText={step === 5 ? 'Submitting…' : 'Saving…'}>{step === 5 ? 'Submit and book my call' : 'Continue'}</SubmitButton>
            </div>
          </form>
        )}
      </FlowCard>
    </FlowFrame>
  );
}
