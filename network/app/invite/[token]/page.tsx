import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Aurora, Logo, Field } from '@/components/ui';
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
      <div className="grid min-h-screen place-items-center px-4 py-10"><Aurora dense />
        <div className="w-full max-w-md"><div className="mb-8 flex justify-center"><Logo name={b.name} /></div>
          <div className="card text-center">
            <h1 className="text-xl font-semibold">{WHY[chk.reason]}</h1>
            <p className="mt-2 text-sm text-muted">{chk.reason === 'used' ? 'Log in with the account you created.' : 'Ask the partnerships team to send you a new invite.'}</p>
            <div className="mt-5 flex justify-center gap-2">{chk.reason === 'used' ? <Link href="/login" className="btn-dark">Log in</Link> : <Link href="/invite/resend" className="btn-ghost">Request a new invite</Link>}</div>
          </div>
        </div>
      </div>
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
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
        <Logo name={b.name} href={`/invite/${token}`} />
        <span className="label">Private onboarding</span>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-24">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="label">Step {idx + 1} of {STEPS.length} · {step.title}</span>
          <span className="num text-muted">{done}/{STEPS.length - 1} sections done</span>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-line/10" role="progressbar" aria-valuenow={pctDone} aria-valuemin={0} aria-valuemax={100} aria-label="Onboarding progress">
          <div className="h-full rounded-full bg-uv transition-all" style={{ width: `${Math.max(4, pctDone)}%` }} />
        </div>
        <nav aria-label="Steps" className="mt-4 flex flex-wrap gap-2">
          {STEPS.map((s, i) => {
            const ok = s.id !== 'account' && missing(s.id, p).length === 0;
            const reachable = i <= Math.max(earliestGap, idx);
            const cls = `chip py-1 text-xs ${i === idx ? 'border-uv bg-iris/30 font-semibold' : ''} ${ok ? '' : 'opacity-80'}`;
            return reachable ? <Link key={s.id} href={`/invite/${token}?step=${s.id}`} className={cls}>{ok ? '✓ ' : ''}{s.title}</Link> : <span key={s.id} className={`${cls} opacity-50`}>{s.title}</span>;
          })}
        </nav>

        <h1 className="mt-8 text-[30px] font-semibold tracking-tight sm:text-[38px]">
          {idx === 0 ? <>Welcome, <span className="pop">{(p.display_name || inv.name || 'partner').split(' ')[0]}.</span></> : step.title}
        </h1>
        <p className="mt-2 text-muted">{idx === 0 ? `You're invited to ${b.name}. About 10 minutes. Your answers save as you go, so you can stop and come back with the same link.` : step.blurb}</p>
        {sp.error && <p role="alert" className="mt-4 rounded-xl bg-[#fde2df] px-4 py-3 text-sm text-bad">{sp.error}</p>}

        <div className="card mt-6">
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
                    <fieldset key={pl.id} className={`rounded-2xl border p-4 ${i === 0 ? 'border-uv/40 bg-iris/10' : 'border-line/10 bg-card/50'}`}>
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
              <fieldset><legend className="label mb-2">Audience age</legend>
                <div className="flex flex-wrap gap-2">{AGE_RANGES.map((a) => <label key={a} className="chip cursor-pointer py-1.5"><input type="checkbox" name="audience_age" value={a} defaultChecked={(p.audience_age ?? []).includes(a)} className="accent-[#5B2EFF]" />{a}</label>)}</div></fieldset>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Where your audience lives"><input className="input" name="audience_location" defaultValue={p.audience_location} placeholder="e.g. mostly US, Texas and Georgia" /></Field>
                <Field label="Their interests"><input className="input" name="interests" defaultValue={p.interests} placeholder="e.g. saving, investing, starting an LLC" /></Field>
              </div>
              <fieldset><legend className="label mb-2">How you create</legend>
                <div className="flex flex-wrap gap-2">{CONTENT_STYLES.map((c) => <label key={c} className="chip cursor-pointer py-1.5"><input type="checkbox" name="content_styles" value={c} defaultChecked={(p.content_styles ?? []).includes(c)} className="accent-[#5B2EFF]" />{c}</label>)}</div></fieldset>
              <Footer formId={formId} token={token} step={step.id} />
            </form>
          )}

          {step.id === 'goals' && (
            <form id={formId} action={saveStep} className="space-y-5">
              <Hidden token={token} step={step.id} />
              <Field label="Affiliate experience"><select className="input" name="experience" defaultValue={p.experience ?? ''}><option value="">Select one</option>{EXPERIENCE.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <Field label="Networks or programs you've used" hint="Optional. e.g. Impact, ShareASale, bank referral programs."><input className="input" name="networks_used" defaultValue={p.networks_used} /></Field>
              <fieldset><legend className="label mb-2">Offer categories that fit your audience</legend>
                <div className="flex flex-wrap gap-2">{verticals.map((v) => <label key={v} className="chip cursor-pointer py-1.5"><input type="checkbox" name="offer_categories" value={v} defaultChecked={(p.offer_categories ?? []).includes(v)} className="accent-[#5B2EFF]" />{v}</label>)}</div></fieldset>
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
                {avatarPreview ? <img src={avatarPreview} alt="" width={72} height={72} className="h-[72px] w-[72px] rounded-full border border-line/10 object-cover" />
                  : <div className="grid h-[72px] w-[72px] place-items-center rounded-full bg-ink text-xl font-semibold text-iris">{(p.display_name ?? 'N')[0]}</div>}
                <p className="text-sm text-muted">{p.photo === 'uploaded' ? 'Photo uploaded. You can replace it below.' : avatarPreview ? 'This is your Instagram picture. Keep it, or upload a different photo.' : 'Upload a clear photo of you. JPG, PNG, or WebP, up to 2 MB.'}</p>
              </div>
              <form action={uploadPhoto} className="space-y-3">
                <input type="hidden" name="token" value={token} />
                <input type="file" name="photo" accept="image/png,image/jpeg,image/webp" className="block w-full text-sm" />
                <div className="flex flex-wrap gap-2"><button className="btn-primary">Upload and continue</button></div>
              </form>
              <form action={uploadPhoto}><input type="hidden" name="token" value={token} /><input type="hidden" name="skip" value="1" />
                <button className="btn-ghost">{avatarPreview ? 'Use my Instagram picture' : 'Skip for now'}</button></form>
            </div>
          )}

          {step.id === 'account' && (
            <div>
              <p className="text-sm text-muted">Your login is for <b>{inv.email}</b>. After this: a short agreement, a 5-question compliance check, secure payout and tax setup, then you pick your offers and your links unlock.</p>
              {google && <a href={`/api/auth/google?invite=${token}`} className="btn-ghost mt-5 w-full">Continue with Google</a>}
              <form action={setupAccount} className="mt-5 space-y-4">
                <input type="hidden" name="token" value={token} />
                <Field label="Password" hint="At least 10 characters with a number."><input className="input" type="password" name="password" required minLength={10} autoComplete="new-password" /></Field>
                <Field label="Confirm password"><input className="input" type="password" name="password2" required autoComplete="new-password" /></Field>
                <button className="btn-primary w-full">Create my account</button>
              </form>
              <p className="mt-4 text-xs text-muted">Invite expires {new Date(inv.expires_at).toLocaleDateString('en-US', { dateStyle: 'medium' })}.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Hidden({ token, step }: { token: string; step: StepId }) {
  return <><input type="hidden" name="token" value={token} /><input type="hidden" name="step" value={step} /></>;
}

function Footer({ formId, token, step }: { formId: string; token: string; step: StepId }) {
  const i = STEPS.findIndex((s) => s.id === step);
  return (
    <div className="flex flex-col-reverse items-start justify-between gap-3 border-t border-line/10 pt-4 sm:flex-row sm:items-center">
      <AutoSave formId={formId} token={token} step={step} />
      <div className="flex gap-2">
        {i > 0 && <Link href={`/invite/${token}?step=${STEPS[i - 1].id}`} className="btn-ghost">Back</Link>}
        <button className="btn-primary">Continue</button>
      </div>
    </div>
  );
}
