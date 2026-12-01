import { redirect } from 'next/navigation';
import SocialsFields from '@/components/SocialsFields';
import { Aurora, Logo, Field, Pill } from '@/components/ui';
import { requirePartner } from '@/lib/auth';
import { asPartner, one } from '@/lib/db';
import { brand } from '@/lib/settings';
import { fmt } from '@/lib/money';
import { QUIZ } from '@/lib/quiz';
import { signAgreement, saveProfile, confirmPayout, confirmTax, submitQuiz, finishOnboarding } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Get set up' };

export default async function Onboarding({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { partner } = await requirePartner({ allowOnboarding: true });
  if (partner.status === 'active') redirect('/app');
  const b = await brand();
  const ob = (await one(`select onboarding, display_name, leaderboard_opt_in, socials from partners where id=$1`, [partner.id]))!;
  const o = ob.onboarding ?? {};
  const offers = await asPartner(partner.id, (t) => t.query(`select id, name, vertical, net_payout_cents, payout_is_estimate from partner_offer_catalog() where link_ready`));
  const steps = [
    ['Partner agreement', !!o.agreement], ['Profile', !!o.profile], ['Payout details', !!o.payout], ['Tax form', !!o.tax], ['Compliance check', !!o.quiz], ['First links', false],
  ] as const;
  const current = steps.findIndex(([, d]) => !d);

  return (
    <div className="min-h-screen">
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4"><Logo name={b.name} href="/app/onboarding" />
        <form action="/api/auth/logout" method="post"><button className="text-sm text-muted hover:text-fg">Log out</button></form></header>
      <main className="mx-auto max-w-3xl px-4 pb-24">
        <div className="label">Get set up · {steps.filter(([, d]) => d).length} of 6 done</div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-line/10" role="progressbar" aria-valuenow={Math.round((steps.filter(([, d]) => d).length / 6) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Setup progress">
          <div className="h-full rounded-full bg-uv" style={{ width: `${Math.max(4, Math.round((steps.filter(([, d]) => d).length / 6) * 100))}%` }} />
        </div>
        <h1 className="mt-3 text-[30px] font-semibold tracking-tight sm:text-[38px]">Six quick steps, then your <span className="pop">links unlock.</span></h1>
        {sp.error && <p role="alert" className="mt-4 rounded-xl bg-[#fde2df] px-4 py-3 text-sm text-bad">{({ sign: 'Type your full name and tick the box to sign.', profile: 'Add a display name.', steps: 'Finish the earlier steps first.', offers: 'Pick at least one offer.' } as any)[sp.error] ?? 'Please try again.'}</p>}
        <ol className="mt-8 space-y-4">
          {steps.map(([name, done], i) => (
            <li key={name} className={`card ${i === current ? 'ring-2 ring-uv/30' : ''}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3"><span className={`grid h-8 w-8 place-items-center rounded-full text-sm font-semibold ${done ? 'bg-aqua text-[#06463a]' : i === current ? 'bg-uv text-white' : 'bg-line/10 text-muted'}`}>{done ? '✓' : i + 1}</span><h2 className="font-semibold">{name}</h2></div>
                {done && <Pill tone="good">Done</Pill>}
              </div>
              {i === current && (
                <div className="mt-5">
                  {i === 0 && (
                    <form action={signAgreement} className="space-y-4">
                      <div className="max-h-56 overflow-y-auto rounded-xl border border-line/10 bg-card/60 p-4 text-sm leading-relaxed text-muted">
                        <p><b>{b.name} Partner Agreement (summary).</b> You promote offers using only your assigned links. You clearly disclose your commission in every post (FTC). You will not use fake, bot, incentivized, or misleading traffic, brand bidding, or spam. You will not promise approval, rates, or results. Commissions are earned only on conversions the advertiser approves and can be reversed if the advertiser reverses them. We may pause your account to review quality or compliance issues. You keep your share of approved commissions as shown in your dashboard. Full terms: <a className="text-uv underline" href="/legal/partner-terms" target="_blank">Partner Terms</a>.</p>
                      </div>
                      <Field label="Type your full legal name to sign"><input className="input" name="signature" required /></Field>
                      <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="agree" required className="mt-0.5 h-4 w-4 accent-[#5B2EFF]" />I have read and agree to the Partner Agreement. My signature, the time, and a hashed IP are stored as a record.</label>
                      <button className="btn-primary">Sign agreement</button>
                    </form>
                  )}
                  {i === 1 && (
                    <form action={saveProfile} className="space-y-4">
                      <Field label="Display name" hint="Shown on your profile page, and on the leaderboard if you opt in."><input className="input" name="display_name" defaultValue={ob.display_name} required /></Field>
                      <SocialsFields socials={ob.socials ?? []} />
                      <Field label="Main platform"><select className="input" name="platform">{['TikTok', 'Instagram', 'YouTube', 'Facebook', 'Email', 'Other'].map((x) => <option key={x}>{x}</option>)}</select></Field>
                      <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="leaderboard" defaultChecked={ob.leaderboard_opt_in} className="h-4 w-4 accent-[#5B2EFF]" />Show me on the partner leaderboard (display name only)</label>
                      <button className="btn-primary">Save profile</button>
                    </form>
                  )}
                  {i === 2 && (
                    <form action={confirmPayout} className="space-y-4">
                      <p className="text-sm text-muted">Payouts are handled by our payments provider. You enter your bank details on their secure page. We never see or store your bank or card numbers.</p>
                      {process.env.PAYOUT_ONBOARDING_URL
                        ? <a href={process.env.PAYOUT_ONBOARDING_URL} target="_blank" rel="noopener noreferrer" className="btn-dark">Open secure payout setup</a>
                        : <p className="rounded-xl bg-peach/50 px-4 py-3 text-sm">The team will email you a secure payout setup link from our payments provider. Confirm below to continue.</p>}
                      <button className="btn-primary">{process.env.PAYOUT_ONBOARDING_URL ? "I've finished payout setup" : 'Continue'}</button>
                    </form>
                  )}
                  {i === 3 && (
                    <form action={confirmTax} className="space-y-4">
                      <p className="text-sm text-muted">US partners submit a W-9, partners outside the US a W-8BEN. This is done on a secure hosted form, never in our database.</p>
                      {process.env.TAX_FORM_URL
                        ? <a href={process.env.TAX_FORM_URL} target="_blank" rel="noopener noreferrer" className="btn-dark">Open secure tax form</a>
                        : <p className="rounded-xl bg-peach/50 px-4 py-3 text-sm">The team will email you a secure tax form link. Confirm below to continue.</p>}
                      <button className="btn-primary">{process.env.TAX_FORM_URL ? "I've submitted my tax form" : 'Continue'}</button>
                    </form>
                  )}
                  {i === 4 && (
                    <form action={submitQuiz} className="space-y-5">
                      <p className="text-sm text-muted">Disclosure rules in 60 seconds: always say you earn a commission, up front, in every post with a link. Never promise approval, income, or results. Never pay people to sign up. Answer all 5 correctly to continue.</p>
                      {sp.quiz && <p role="alert" className="rounded-xl bg-peach/60 px-4 py-3 text-sm">You got {sp.quiz} of 5. Read the rules above and try again.</p>}
                      {QUIZ.map((x, qi) => (
                        <fieldset key={qi}><legend className="mb-2 font-medium">{qi + 1}. {x.q}</legend>
                          <div className="space-y-1.5">{x.options.map((op, oi) => <label key={oi} className="flex items-start gap-3 text-sm"><input type="radio" name={`q${qi}`} value={oi} required className="mt-0.5 accent-[#5B2EFF]" />{op}</label>)}</div>
                        </fieldset>
                      ))}
                      <button className="btn-primary">Check my answers</button>
                    </form>
                  )}
                  {i === 5 && (
                    <form action={finishOnboarding} className="space-y-4">
                      <p className="text-sm text-muted">Pick the offers that fit your audience. We&apos;ll create your tracked link for each one. You can add more any time.</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {offers.map((of: any) => (
                          <label key={of.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line/10 bg-card/60 p-3 text-sm has-[:checked]:border-uv has-[:checked]:bg-iris/20">
                            <span className="flex items-center gap-3"><input type="checkbox" name="offers" value={of.id} className="accent-[#5B2EFF]" />{of.name}</span>
                            <span className="num text-muted">{fmt(of.net_payout_cents)}{of.payout_is_estimate ? ' est.' : ''}</span>
                          </label>
                        ))}
                      </div>
                      <button className="btn-primary">Create my links</button>
                    </form>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
