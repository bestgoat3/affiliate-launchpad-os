import Link from 'next/link';
import { Aurora, Logo, Field } from '@/components/ui';
import { one } from '@/lib/db';
import { brand, cohortStatus } from '@/lib/settings';
import { startApplication, saveStep } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Apply' };

const STEPS = ['You', 'Your channels', 'Your audience', 'Experience', 'Why you'];
const ERR: Record<string, string> = {
  fields: 'Please fill in every field. Use a real email address.', socials: 'Add at least one social profile.', agree: 'Please tick every agreement to continue.',
  expired: 'That application link is not valid. Start again below.', rate: 'Too many attempts. Try again in an hour.',
};
const PLATFORMS = ['TikTok', 'Instagram', 'YouTube', 'Facebook', 'X', 'Newsletter', 'Podcast', 'Other'];
const STYLES = ['Lives', 'Short-form video', 'Long-form video', 'Stories', 'Email list', 'Paid ads', 'Blog / SEO'];
const OFFER_TYPES = ['Business formation', 'Business banking', 'Savings / banking', 'Loans', 'Debt relief', 'Insurance', 'Investing'];

export default async function Apply({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const b = await brand();
  const cohort = await cohortStatus();
  const app = sp.t ? await one(`select * from applications where resume_token=$1`, [sp.t]) : null;
  const step = app ? Math.min(5, Math.max(2, Number(sp.step) || 2)) : 1;
  const a = app?.answers ?? {};
  const full = cohort.filled >= cohort.cap;

  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4"><Logo name={b.name} /><Link href="/login" className="text-sm text-muted hover:text-fg">Partner login</Link></header>
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-6">
        <div className="label">Step {step} of 5 · {STEPS[step - 1]}</div>
        <div className="mt-3 flex gap-1.5" aria-hidden>{STEPS.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? 'bg-uv' : 'bg-line/10'}`} />)}</div>
        <h1 className="mt-6 text-[30px] font-semibold leading-tight tracking-tight sm:text-[38px]">
          {step === 1 ? <>Let&apos;s see if you <span className="pop">qualify.</span></> : step === 2 ? <>Where do you <span className="pop">post?</span></> : step === 3 ? <>Who is your <span className="pop">audience?</span></> : step === 4 ? <>Your <span className="pop">experience.</span></> : <>Last step: <span className="pop">why you?</span></>}
        </h1>
        {full && step === 1 && <p className="mt-3 text-sm text-muted">The founding cohort is full right now. You can still apply and we&apos;ll put you first on the waitlist.</p>}
        {sp.error && <p role="alert" className="mt-4 rounded-xl bg-[#fde2df] px-4 py-3 text-sm text-bad">{ERR[sp.error] ?? 'Something went wrong.'}</p>}

        <div className="card mt-6">
          {step === 1 ? (
            <form action={startApplication} className="space-y-4">
              <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
              <input type="hidden" name="code" value={sp.code ?? ''} />
              <Field label="Full name"><input className="input" name="name" required autoComplete="name" /></Field>
              <Field label="Email"><input className="input" type="email" name="email" required autoComplete="email" /></Field>
              <Field label="Phone"><input className="input" type="tel" name="phone" required autoComplete="tel" /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Country"><input className="input" name="country" required defaultValue="United States" autoComplete="country-name" /></Field>
                <Field label="State / region"><input className="input" name="state" autoComplete="address-level1" /></Field>
              </div>
              <button className="btn-primary w-full">Continue</button>
              <p className="text-xs text-muted">Your answers save as you go. We&apos;ll email you a link to confirm your address.</p>
            </form>
          ) : (
            <form action={saveStep} className="space-y-4">
              <input type="hidden" name="t" value={sp.t} />
              <input type="hidden" name="step" value={step} />
              {step === 2 && (
                <div className="space-y-4">
                  <p className="text-sm text-muted">Add your main profiles. Rough numbers are fine; we check them on the call.</p>
                  {Array.from({ length: 4 }).map((_, i) => {
                    const s = (a.socials ?? [])[i] ?? {};
                    return (
                      <div key={i} className="grid gap-2 rounded-xl border border-line/10 p-3 sm:grid-cols-[1fr_1.4fr_1fr_1fr]">
                        <select name={`platform_${i}`} className="input" defaultValue={s.platform ?? PLATFORMS[i]} aria-label="Platform">{PLATFORMS.map((p) => <option key={p}>{p}</option>)}</select>
                        <input name={`handle_${i}`} className="input" placeholder="@handle or link" defaultValue={s.handle ?? ''} aria-label="Handle" />
                        <input name={`followers_${i}`} className="input" inputMode="numeric" placeholder="Followers" defaultValue={s.followers ?? ''} aria-label="Followers" />
                        <input name={`views_${i}`} className="input" inputMode="numeric" placeholder="Avg views" defaultValue={s.avg_views ?? ''} aria-label="Average views" />
                      </div>
                    );
                  })}
                </div>
              )}
              {step === 3 && (
                <>
                  <Field label="Your niche" hint="e.g. personal finance, small business, side hustles, real estate"><input className="input" name="niche" defaultValue={a.niche ?? ''} required /></Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Audience age range"><input className="input" name="audience_age" placeholder="25-44" defaultValue={a.audience_age ?? ''} /></Field>
                    <Field label="Audience location"><input className="input" name="audience_location" placeholder="Mostly US" defaultValue={a.audience_location ?? ''} /></Field>
                  </div>
                  <Field label="Audience interests"><input className="input" name="interests" defaultValue={a.interests ?? ''} /></Field>
                  <fieldset><legend className="mb-2 text-sm font-medium">Content you make</legend>
                    <div className="flex flex-wrap gap-2">{STYLES.map((s) => <label key={s} className="chip cursor-pointer py-1.5"><input type="checkbox" name="content_styles" value={s} defaultChecked={(a.content_styles ?? []).includes(s)} className="accent-[#5B2EFF]" />{s}</label>)}</div>
                  </fieldset>
                </>
              )}
              {step === 4 && (
                <>
                  <Field label="Affiliate experience">
                    <select name="experience" className="input" defaultValue={a.experience ?? 'None yet'}>{['None yet', 'Some (a few programs)', 'Advanced (years, consistent income)'].map((x) => <option key={x}>{x}</option>)}</select>
                  </Field>
                  <Field label="Networks or programs you've used"><input className="input" name="networks_used" defaultValue={a.networks_used ?? ''} placeholder="Impact, Amazon, ClickBank..." /></Field>
                  <fieldset><legend className="mb-2 text-sm font-medium">Offers that fit your audience</legend>
                    <div className="flex flex-wrap gap-2">{OFFER_TYPES.map((s) => <label key={s} className="chip cursor-pointer py-1.5"><input type="checkbox" name="offer_types" value={s} defaultChecked={(a.offer_types ?? []).includes(s)} className="accent-[#5B2EFF]" />{s}</label>)}</div>
                  </fieldset>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Hours per week you'll commit"><input className="input" type="number" min={0} max={80} name="hours_per_week" defaultValue={a.hours_per_week ?? ''} required /></Field>
                    <Field label="Your 90-day income goal"><input className="input" name="goal_90d" defaultValue={a.goal_90d ?? ''} placeholder="$2,000" /></Field>
                  </div>
                </>
              )}
              {step === 5 && (
                <>
                  <Field label="Why you? (2-3 sentences)"><textarea className="input min-h-[120px] py-3" name="why" required defaultValue={a.why ?? ''} /></Field>
                  <fieldset className="space-y-2.5 text-sm">
                    {[
                      ['ftc', 'I will clearly disclose my commission in every post, as FTC rules require.'],
                      ['no_fake_traffic', 'I will not use fake, bot, or incentivized traffic (no paying people to sign up).'],
                      ['no_misleading', 'I will not make misleading claims, such as guaranteed approval or income.'],
                      ['terms', 'I agree to the Partner Terms and Privacy Policy.'],
                    ].map(([n, l]) => <label key={n} className="flex items-start gap-3"><input type="checkbox" name={n} required className="mt-0.5 h-4 w-4 accent-[#5B2EFF]" /><span>{l}</span></label>)}
                  </fieldset>
                  <p className="text-xs text-muted">Read the <Link className="underline" href="/legal/partner-terms" target="_blank">Partner Terms</Link> and <Link className="underline" href="/legal/privacy" target="_blank">Privacy Policy</Link>.</p>
                </>
              )}
              <div className="flex gap-3 pt-2">
                {step > 2 && <Link href={`/apply?t=${sp.t}&step=${step - 1}`} className="btn-ghost">Back</Link>}
                <button className="btn-primary flex-1">{step === 5 ? 'Submit and book my call' : 'Continue'}</button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
