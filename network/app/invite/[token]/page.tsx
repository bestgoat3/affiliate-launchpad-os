import Link from '@/components/AppLink';
import SafeImg from '@/components/SafeImg';
import { redirect } from 'next/navigation';
import { Field } from '@/components/ui';
import { FlowFrame, FlowCard, Alert } from '@/components/flows/Flow';
import SubmitButton from '@/components/flows/SubmitButton';
import { IconCheck, IconLock, IconClock } from '@/components/flows/Icons';
import AutoSave from '@/components/AutoSave';
import { brand } from '@/lib/settings';
import { STEPS, PLATFORMS, CONTENT_STYLES, EXPERIENCE, AGE_RANGES, US_STATES, missing, firstIncomplete, fallbackAvatar, type StepId } from '@/lib/creator-profile';
import { inviteContext, saveInviteProfile } from '@/lib/invite-onboarding';
import { saveStep, uploadPhoto, setupAccount } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your onboarding', robots: { index: false } };

const WHY: Record<string, string> = {
  invalid: 'This invite link is not valid.', expired: 'This invite has expired.', revoked: 'This invite was replaced or cancelled.', used: 'This invite has already been used.',
};
const COUNTRIES = ['United States', 'Canada', 'United Kingdom', 'Australia', 'Puerto Rico', 'Other'];

export default async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string>> }) {
  const { token } = await params;
  const sp = await searchParams;
  const b = await brand();
  const { chk, profile: p, verticals } = await inviteContext(token);
  const google = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

  if (!chk.ok) {
    return (
      <FlowFrame brandName={b.name} width="sm">
        <FlowCard className="flow-rise text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-ink text-pearl"><IconLock size={20} /></span>
          <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.02em]">{WHY[chk.reason]}</h1>
          <p className="mt-2 text-[15px] text-muted">{chk.reason === 'used' ? 'Log in with the account you created.' : 'Invite links are private and time-limited. Ask the partnerships team for a fresh one.'}</p>
          <div className="mt-6 flex justify-center gap-2">{chk.reason === 'used' ? <Link href="/login" className="btn-dark h-12 px-7">Log in</Link> : <Link href="/invite/resend" className="btn-ghost h-12 px-7">Request a new invite</Link>}</div>
        </FlowCard>
      </FlowFrame>
    );
  }

  const inv = chk.invite;
  const requested = STEPS.findIndex((s) => s.id === sp.step);
  const earliestGap = firstIncomplete(p);
  // Steps already answered (e.g. from the application) are skipped; you can always go back.
  let idx = requested >= 0 ? requested : earliestGap;
  if (STEPS[idx].id === 'account' && earliestGap < STEPS.length - 1) idx = earliestGap;
  const step = STEPS[idx];
  if (!inv.progress?.opened_at || inv.progress?.step !== step.id) await saveInviteProfile(inv.id, step.id === 'account' ? p : {}, step.id);
  if (requested < 0 && sp.step) redirect(`/invite/${token}`);
  const done = STEPS.filter((s) => s.id !== 'account' && missing(s.id, p).length === 0).length;
  const pctDone = Math.round(((idx) / (STEPS.length)) * 100);
  const formId = `step-${step.id}`;
  const soc = (id: string) => (p.socials ?? []).find((s) => s.platform === id);
  const avatarPreview = p.photo === 'uploaded' ? null : fallbackAvatar(p.socials ?? []);

  return (
    <FlowFrame brandName={b.name} width="lg" right={<span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted"><IconLock size={14} />Private onboarding</span>}>
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <span className="font-semibold">Step {idx + 1} <span className="text-muted">of {STEPS.length}</span> <span className="text-muted">· {step.title}</span></span>
          <span className="num text-muted">{done}/{STEPS.length - 1} done</span>
        </div>
        <div className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-line/[0.08]" role="progressbar" aria-valuenow={pctDone} aria-valuemin={0} aria-valuemax={100} aria-label="Onboarding progress">
          <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-uv to-[#8F72FF] transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${Math.max(5, pctDone)}%` }} />
        </div>
        <nav aria-label="Steps" className="-mx-1 mt-4 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {STEPS.map((s, i) => {
            const ok = s.id !== 'account' && missing(s.id, p).length === 0;
            const reachable = i <= Math.max(earliestGap, idx);
            const on = i === idx;
            const cls = `inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] transition ${on ? 'border-ink bg-ink font-semibold text-pearl' : ok ? 'border-line/12 bg-card/70 text-fg hover:border-uv/40' : 'border-line/10 bg-card/40 text-muted'}`;
            const dot = ok && !on ? <span className="grid h-4 w-4 place-items-center rounded-full bg-uv text-white"><IconCheck size={10} /></span> : <span className={`num text-[11px] ${on ? 'text-iris' : ''}`}>{i + 1}</span>;
            return reachable ? <Link key={s.id} href={`/invite/${token}?step=${s.id}`} aria-current={on ? 'step' : undefined} className={cls}>{dot}{s.title}</Link> : <span key={s.id} className={`${cls} opacity-60`}>{dot}{s.title}</span>;
          })}
        </nav>

        <div className="flow-rise mt-10">
          {idx === 0 && <div className="label">Welcome to {b.name}</div>}
          <h1 className="mt-3 text-balance text-[34px] font-semibold leading-[1.04] tracking-[-0.025em] sm:text-[46px]">
            {idx === 0 ? <>Welcome, <span className="pop">{(p.display_name || inv.name || 'partner').split(' ')[0]}.</span></> : step.title}
          </h1>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-muted">{idx === 0 ? `You're invited to ${b.name}. About 10 minutes. Your answers save as you go, so you can stop and come back with the same link.` : step.blurb}</p>
          {idx === 0 && <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-muted"><IconClock size={14} />About 10 minutes · saves automatically</p>}
        </div>
        {sp.error && <Alert>{sp.error}</Alert>}

        <FlowCard className="flow-rise-2 mt-8">
          {step.id === 'about' && (
            <form id={formId} action={saveStep} className="space-y-4">
              <Hidden token={token} step={step.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Legal name" hint="As on your ID. Used for payouts and tax forms only."><input className="input" name="legal_name" defaultValue={p.legal_name} required autoComplete="name" /></Field>
                <Field label="Display name" hint="What partners and the team see."><input className="input" name="display_name" defaultValue={p.display_name} required /></Field>
                <Field label="Phone"><input className="input" name="phone" type="tel" defaultValue={p.phone} required autoComplete="tel" /></Field>
                <Field label="Country"><select className="input" name="country" defaultValue={p.country || 'United States'}>{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
                <Field label="State (US)" hint="Most offers are available to US residents and US audiences only."><select className="input" name="state" defaultValue={p.state ?? ''}><option value="">Select state</option>{US_STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
              </div>
              <label className="flex items-start gap-2.5 text-sm text-muted"><input type="checkbox" name="sms_opt_in" defaultChecked={!!p.sms_opt_in} className="mt-0.5 accent-[#5B2EFF]" /><span>Text me partner updates (payout reminders, new offers). Up to a few messages a month. Reply STOP any time.</span></label>
              <Footer formId={formId} token={token} step={step.id} />
            </form>
          )}

          {step.id === 'socials' && (
            <form id={formId} action={saveStep} className="space-y-5">
              <Hidden token={token} step={step.id} />
              <p className="text-sm text-muted">Add every platform you post on. Handle is enough; we build the link. Followers and typical views help us match you to the right offers (rough numbers are fine, like 12k).</p>
              <div className="space-y-3">
                {PLATFORMS.map((pl, i) => {
                  const s = soc(pl.id);
                  return (
                    <fieldset key={pl.id} className={`rounded-2xl border p-4 transition-colors ${i === 0 ? 'border-uv/35 bg-iris/[0.12]' : 'border-line/10 bg-card/50 focus-within:border-uv/35'}`}>
                      <legend className="px-1 text-sm font-semibold">{pl.label}{i === 0 ? ' · start here' : ''}</legend>
                      <div className="grid gap-3 sm:grid-cols-4">
                        <label className="sm:col-span-2 text-xs text-muted">{pl.id === 'other' ? 'Link' : 'Handle'}
                          <input className="input mt-1" name={`${pl.id}_handle`} defaultValue={pl.id === 'other' ? s?.url : s?.handle} placeholder={pl.id === 'other' ? 'https://…' : '@yourhandle'} autoCapitalize="none" spellCheck={false} /></label>
                        <label className="text-xs text-muted">Followers<input className="input mt-1" name={`${pl.id}_followers`} defaultValue={s?.followers ?? ''} inputMode="numeric" placeholder="e.g. 12k" /></label>
                        <label className="text-xs text-muted">Avg views<input className="input mt-1" name={`${pl.id}_views`} defaultValue={s?.avg_views ?? ''} inputMode="numeric" placeholder="per post" /></label>
                      </div>
                    </fieldset>
                  );
                })}
              </div>
              <Field label="Primary platform" hint="Where most of your audience is."><select className="input" name="primary_platform" defaultValue={p.primary_platform || 'instagram'}>{PLATFORMS.map((pl) => <option key={pl.id} value={pl.id}>{pl.label}</option>)}</select></Field>
              <Footer formId={formId} token={token} step={step.id} />
            </form>
          )}

          {step.id === 'audience' && (
            <form id={formId} action={saveStep} className="space-y-5">
              <Hidden token={token} step={step.id} />
              <Field label="Your niche" hint="e.g. personal finance for young families, side hustles, small business, credit."><input className="input" name="niche" defaultValue={p.niche} required /></Field>
              <fieldset><legend className="mb-3 text-sm font-medium">Audience age</legend>
                <div className="flex flex-wrap gap-2">{AGE_RANGES.map((a) => <label key={a} className="flow-choice"><input type="checkbox" name="audience_age" value={a} defaultChecked={(p.audience_age ?? []).includes(a)} /><span className="flow-tick" aria-hidden />{a}</label>)}</div></fieldset>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Where your audience lives"><input className="input" name="audience_location" defaultValue={p.audience_location} placeholder="e.g. mostly US, Texas and Georgia" /></Field>
                <Field label="Their interests"><input className="input" name="interests" defaultValue={p.interests} placeholder="e.g. saving, investing, starting an LLC" /></Field>
              </div>
              <fieldset><legend className="mb-3 text-sm font-medium">How you create</legend>
                <div className="flex flex-wrap gap-2">{CONTENT_STYLES.map((c) => <label key={c} className="flow-choice"><input type="checkbox" name="content_styles" value={c} defaultChecked={(p.content_styles ?? []).includes(c)} /><span className="flow-tick" aria-hidden />{c}</label>)}</div></fieldset>
              <Footer formId={formId} token={token} step={step.id} />
            </form>
          )}

          {step.id === 'goals' && (
            <form id={formId} action={saveStep} className="space-y-5">
              <Hidden token={token} step={step.id} />
              <Field label="Affiliate experience"><select className="input" name="experience" defaultValue={p.experience ?? ''}><option value="">Select one</option>{EXPERIENCE.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="Networks or programs you've used" hint="Optional. e.g. Impact, ShareASale, bank referral programs."><input className="input" name="networks_used" defaultValue={p.networks_used} /></Field>
              <fieldset><legend className="mb-3 text-sm font-medium">Offer categories that fit your audience</legend>
                <div className="flex flex-wrap gap-2">{verticals.map((v) => <label key={v} className="flow-choice"><input type="checkbox" name="offer_categories" value={v} defaultChecked={(p.offer_categories ?? []).includes(v)} /><span className="flow-tick" aria-hidden />{v}</label>)}</div></fieldset>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Hours per week you'll commit"><input className="input" name="hours_per_week" inputMode="numeric" defaultValue={p.hours_per_week ?? ''} required /></Field>
                <Field label="Your 90-day income goal"><input className="input" name="goal_90d" defaultValue={p.goal_90d} placeholder="e.g. $3,000" required /></Field>
              </div>
              <Footer formId={formId} token={token} step={step.id} />
            </form>
          )}

          {step.id === 'photo' && (
            <div className="space-y-5">
              <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <span className="flow-ring shrink-0">{avatarPreview ? <SafeImg src={avatarPreview} alt="" width={84} height={84} className="h-[84px] w-[84px] rounded-full border-[3px] border-pearl object-cover"
                  fallback={<span className="grid h-[84px] w-[84px] place-items-center rounded-full border-[3px] border-pearl bg-ink text-2xl font-semibold text-iris">{(p.display_name ?? 'N')[0]}</span>} />
                  : <span className="grid h-[84px] w-[84px] place-items-center rounded-full border-[3px] border-pearl bg-ink text-2xl font-semibold text-iris">{(p.display_name ?? 'N')[0]}</span>}</span>
                <p className="text-sm text-muted">{p.photo === 'uploaded' ? 'Photo uploaded. You can replace it below.' : avatarPreview ? 'This is your Instagram picture. Keep it, or upload a different photo.' : 'Upload a clear photo of you. JPG, PNG, or WebP, up to 2 MB.'}</p>
              </div>
              <form action={uploadPhoto} className="space-y-3">
                <input type="hidden" name="token" value={token} />
                <label className="block cursor-pointer rounded-2xl border border-dashed border-line/20 bg-card/50 p-5 text-center transition hover:border-uv/50 hover:bg-card/80">
                  <span className="block text-[14px] font-semibold">Choose a photo</span>
                  <span className="mt-1 block text-[12.5px] text-muted">JPG, PNG or WebP · up to 2 MB · square works best</span>
                  <input type="file" name="photo" accept="image/png,image/jpeg,image/webp" className="mx-auto mt-3 block w-full max-w-xs text-sm file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-sm file:font-semibold file:text-pearl" />
                </label>
                <div className="flex flex-wrap gap-2"><SubmitButton className="btn-primary h-12">Upload and continue</SubmitButton></div>
              </form>
              <form action={uploadPhoto}><input type="hidden" name="token" value={token} /><input type="hidden" name="skip" value="1" />
                <button className="btn-ghost h-11">{avatarPreview ? 'Use my Instagram picture' : 'Skip for now'}</button></form>
            </div>
          )}

          {step.id === 'account' && (
            <div>
              <p className="text-sm text-muted">Your login is for <b>{inv.email}</b>. After this: a short agreement, a 5-question compliance check, secure payout and tax setup, then you pick your offers and your links unlock.</p>
              {google && <a href={`/api/auth/google?invite=${token}`} className="btn-ghost mt-5 h-12 w-full">Continue with Google</a>}
              {google && <div className="my-5 flex items-center gap-3 text-[12px] text-muted"><span className="h-px flex-1 bg-line/10" />or use a password<span className="h-px flex-1 bg-line/10" /></div>}
              <form action={setupAccount} className="mt-5 space-y-4">
                <input type="hidden" name="token" value={token} />
                <Field label="Password" hint="At least 10 characters with a number."><input className="input" type="password" name="password" required minLength={10} autoComplete="new-password" /></Field>
                <Field label="Confirm password"><input className="input" type="password" name="password2" required autoComplete="new-password" /></Field>
                <SubmitButton className="btn-primary h-12 w-full text-[15.5px]" pendingText="Creating your account…">Create my account</SubmitButton>
              </form>
              <p className="mt-4 text-xs text-muted">Invite expires {new Date(inv.expires_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}.</p>
            </div>
          )}
        </FlowCard>
    </FlowFrame>
  );
}

function Hidden({ token, step }: { token: string; step: StepId }) {
  return <><input type="hidden" name="token" value={token} /><input type="hidden" name="step" value={step} /></>;
}

function Footer({ formId, token, step }: { formId: string; token: string; step: StepId }) {
  const i = STEPS.findIndex((s) => s.id === step);
  return (
    <div className="flex flex-col-reverse items-stretch justify-between gap-4 border-t border-line/[0.07] pt-6 sm:flex-row sm:items-center">
      <AutoSave formId={formId} token={token} step={step} />
      <div className="flex gap-2">
        {i > 0 && <Link href={`/invite/${token}?step=${STEPS[i - 1].id}`} className="btn-ghost h-12 px-6">Back</Link>}
        <SubmitButton className="btn-primary h-12 flex-1 px-7 sm:flex-none" pendingText="Saving…">Continue</SubmitButton>
      </div>
    </div>
  );
}
