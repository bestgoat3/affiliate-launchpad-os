import { redirect } from 'next/navigation';
import SocialsFields from '@/components/SocialsFields';
import { Aurora, Logo, Field } from '@/components/ui';
import { requirePartner } from '@/lib/auth';
import { asPartner, one } from '@/lib/db';
import { brand } from '@/lib/settings';
import { fmt } from '@/lib/money';
import { QUIZ } from '@/lib/quiz';
import QuizFlow from '@/components/onboarding/QuizFlow';
import { OnboardingSteps, StepForm, StepSubmit } from '@/components/onboarding/OnboardingSteps';
import { mediaAsset, RULES_VIDEO, rulesWatched } from '@/lib/welcome';
import { recordVideoProgress } from '../xp-actions';
import { signAgreement, saveProfile, confirmPayout, confirmTax, submitQuiz, finishOnboarding } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Get set up' };

export default async function Onboarding({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { partner } = await requirePartner({ allowOnboarding: true });
  // Only a creator still onboarding may use this page: an active or paused creator never re-runs it (a pause must not be undoable here).
  if (partner.status !== 'onboarding') redirect('/app');
  const b = await brand();
  const ob = (await one(`select onboarding, display_name, leaderboard_opt_in, socials from partners where id=$1`, [partner.id]))!;
  const o = ob.onboarding ?? {};
  const offers = await asPartner(partner.id, (t) => t.query(`select id, name, vertical, net_payout_cents, payout_is_estimate from partner_offer_catalog() where link_ready`));
  // The rules video + compliance check come first: creators learn what they can and can't do before signing.
  const steps = [
    ['Rules + compliance check', !!o.quiz, 'quiz'], ['Partner agreement', !!o.agreement, 'agreement'], ['Profile', !!o.profile, 'profile'],
    ['Payout details', !!o.payout, 'payout'], ['Tax form', !!o.tax, 'tax'], ['First links', false, 'links'],
  ] as const;
  const rules = mediaAsset(RULES_VIDEO);
  // Until the server has recorded a real watch, the player starts from the beginning (skipping ahead is locked).
  const rulesPct = rulesWatched(o) ? Number(o.xp?.videos?.[RULES_VIDEO]?.pct ?? 0) : 0;

  const bodies: Record<string, React.ReactNode> = {
    quiz: <QuizFlow questions={QUIZ} video={{ mp4: rules.mp4, vtt: rules.vtt, poster: rules.poster, pct: rulesPct }} action={submitQuiz}
      recordProgress={recordVideoProgress} lastScore={sp.quiz != null ? Number(sp.quiz) : null} />,
    agreement: <StepForm step="agreement" action={signAgreement}>
      <div className="max-h-56 overflow-y-auto rounded-xl border border-line/10 bg-card/60 p-4 text-sm leading-relaxed text-muted">
        <p><b>{b.name} Partner Agreement (summary).</b> You promote offers using only your assigned links. You clearly disclose your commission in every post (FTC). You will not use fake, bot, incentivized, or misleading traffic, brand bidding, or spam. You will not promise approval, rates, or results. Commissions are earned only on conversions the advertiser approves and can be reversed if the advertiser reverses them. We may pause your account to review quality or compliance issues. You keep your share of approved commissions as shown in your dashboard. Full terms: <a className="text-uv underline" href="/legal/partner-terms" target="_blank">Partner Terms</a>.</p>
      </div>
      <Field label="Type your full legal name to sign"><input className="input" name="signature" required minLength={3} autoComplete="name" /></Field>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="agree" required className="mt-0.5 h-4 w-4 accent-[#5B2EFF]" />I have read and agree to the Partner Agreement. My signature, the time, and a hashed IP are stored as a record.</label>
      <StepSubmit>Sign agreement</StepSubmit>
    </StepForm>,
    profile: <StepForm step="profile" action={saveProfile}>
      <Field label="Display name" hint="Shown on your profile page, and on the leaderboard if you opt in."><input className="input" name="display_name" defaultValue={ob.display_name} required /></Field>
      <SocialsFields socials={ob.socials ?? []} />
      <Field label="Main platform"><select className="input" name="platform">{['TikTok', 'Instagram', 'YouTube', 'Facebook', 'Email', 'Other'].map((x) => <option key={x}>{x}</option>)}</select></Field>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="leaderboard" defaultChecked={ob.leaderboard_opt_in} className="h-4 w-4 accent-[#5B2EFF]" />Show me on the partner leaderboard (display name only)</label>
      <StepSubmit>Save profile</StepSubmit>
    </StepForm>,
    payout: <StepForm step="payout" action={confirmPayout}>
      <p className="text-sm text-muted">Payouts are handled by our payments provider. You enter your bank details on their secure page. We never see or store your bank or card numbers.</p>
      {process.env.PAYOUT_ONBOARDING_URL
        ? <a href={process.env.PAYOUT_ONBOARDING_URL} target="_blank" rel="noopener noreferrer" className="btn-dark">Open secure payout setup</a>
        : <p className="rounded-xl bg-peach/50 px-4 py-3 text-sm">The team will email you a secure payout setup link from our payments provider. Confirm below to continue.</p>}
      <StepSubmit>{process.env.PAYOUT_ONBOARDING_URL ? "I've finished payout setup" : 'Continue'}</StepSubmit>
    </StepForm>,
    tax: <StepForm step="tax" action={confirmTax}>
      <p className="text-sm text-muted">US partners submit a W-9, partners outside the US a W-8BEN. This is done on a secure hosted form, never in our database.</p>
      {process.env.TAX_FORM_URL
        ? <a href={process.env.TAX_FORM_URL} target="_blank" rel="noopener noreferrer" className="btn-dark">Open secure tax form</a>
        : <p className="rounded-xl bg-peach/50 px-4 py-3 text-sm">The team will email you a secure tax form link. Confirm below to continue.</p>}
      <StepSubmit>{process.env.TAX_FORM_URL ? "I've submitted my tax form" : 'Continue'}</StepSubmit>
    </StepForm>,
    links: <StepForm step="links" action={finishOnboarding} optimistic={false}>
      {offers.length ? (
        <p className="text-sm text-muted">Pick the offers that fit your audience. We&apos;ll create your tracked link for each one. You can add more any time.</p>
      ) : (
        <p data-testid="no-offers" className="rounded-xl border border-line/10 bg-card/60 p-3 text-sm text-muted">Your offers are still being set up, so there are no links to create yet. Finish setup now and your links will appear on your dashboard as soon as an offer is ready. We&apos;ll let the team know.</p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {offers.map((of: any) => (
          <label key={of.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line/10 bg-card/60 p-3 text-sm has-[:checked]:border-uv has-[:checked]:bg-iris/20">
            <span className="flex items-center gap-3"><input type="checkbox" name="offers" value={of.id} className="accent-[#5B2EFF]" />{of.name}</span>
            {Number(of.net_payout_cents) > 0 && <span className="num text-muted">{fmt(of.net_payout_cents)}{of.payout_is_estimate ? ' est.' : ''}</span>}
          </label>
        ))}
      </div>
      <StepSubmit>{offers.length ? 'Create my links' : 'Finish setup'}</StepSubmit>
    </StepForm>,
  };
  for (const [, done, key] of steps) if (done) delete bodies[key]; // only the steps still to do are sent

  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4"><Logo name={b.name} href="/app/onboarding" />
        <form action="/api/auth/logout" method="post"><button className="text-sm text-muted hover:text-fg">Log out</button></form></header>
      <main className="mx-auto max-w-3xl px-4 pb-24">
        <OnboardingSteps steps={steps.map(([name, done, key]) => ({ name, done, key }))} bodies={bodies} intro={<>
          <h1 className="mt-3 text-[30px] font-semibold tracking-tight sm:text-[38px]">Six quick steps, then your <span className="pop">links unlock.</span></h1>
          <p className="mt-2 text-[15px] text-muted">About 6 minutes. Start with the 30-second rules video, then sign, set up your profile and pick your first offers.</p>
          {sp.error && <p role="alert" className="mt-4 rounded-xl bg-[#fde2df] px-4 py-3 text-sm text-bad">{({ sign: 'Type your full name and tick the box to sign.', profile: 'Add a display name.', steps: 'Finish the earlier steps first.', offers: 'Pick at least one offer.', video: 'Watch the rules video all the way through first, then take the check.' } as any)[sp.error] ?? 'Please try again.'}</p>}
        </>} />
      </main>
    </div>
  );
}
