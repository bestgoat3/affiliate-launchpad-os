import Link from 'next/link';
import { Aurora, Logo, Pill, SectionTitle } from '@/components/ui';
import Simulator from '@/components/Simulator';
import ExampleDashboard from '@/components/ExampleDashboard';
import { landingData } from '@/lib/public';
import { fmt } from '@/lib/money';
import { LegalFooter } from '@/components/LegalFooter';

export const dynamic = 'force-dynamic';

const FAQ: [string, string][] = [
  ['How much can I earn?', "It depends on your audience, your content and the offer. We don't guarantee any income. Inside, each offer shows exactly what you earn per approved action, and the simulator above gives a rough estimate. Treat it as a guess, not a promise."],
  ['How much of the payout do I keep?', 'You keep 70% of what the advertiser pays for each approved action. We keep 30% to run tracking, advertiser partnerships, compliance review and support. The number you see on each offer is already your share.'],
  ['When do I get paid?', "Once the advertiser approves a conversion, it moves to approved and is paid on the 30th of the month after it's approved (net 30). Your dashboard shows the status of every conversion and your next payout date, so you never have to guess."],
  ['Why would a conversion be declined or reversed?', "Common reasons: the person didn't finish signing up, didn't qualify, or was a duplicate. Every reversal shows in your dashboard, and you can ask us to review it."],
  ['Do I need a big following?', 'No. We care more about whether your audience fits the offer than follower count. Small, trusted audiences often do well with finance offers.'],
  ['What offers can I promote?', 'Finance offers such as business registration, LLC formation, business checking, high-yield savings, personal loans and debt relief. You choose what fits your audience.'],
  ['Do I have to disclose that I earn money?', 'Yes. FTC rules require a clear disclosure like "I may earn a commission if you sign up through my link." Every offer comes with ready-to-use wording.'],
  ["What can't I say about these offers?", "Don't promise approval, rates you haven't confirmed, or debt and credit results. Don't call anything free money or risk-free. Each offer has a short guide."],
  ['Why is there an application and a call?', 'We keep the network small and high-trust. The call is 15 minutes to make sure the offers fit your audience and that you get set up to win.'],
  ['Who do I contact if something looks wrong?', 'A real person on the partnerships team. Message us from your dashboard and we aim to reply within one business day.'],
];

export default async function Landing() {
  const { brand, offers, cohort, tiers, cutPct } = await landingData();
  const featured = offers.filter((o) => o.featured);
  const locked = offers.length - featured.length;
  const simOffers = offers.filter((o) => o.netCents != null).map((o) => ({ slug: o.slug, name: o.name, netCents: o.netCents!, cvr: o.cvr }));
  const spotsLeft = Math.max(0, cohort.cap - cohort.filled);

  return (
    <div className="grain relative">
      <Aurora />
      <header className="sticky top-0 z-40 border-b border-white/40 bg-pearl/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo name={brand.name} />
          <nav className="flex items-center gap-2">
            <Link href="/login" className="btn-ghost btn-sm hidden sm:inline-flex">Partner login</Link>
            <Link href="/apply" className="btn-primary btn-sm">Apply now</Link>
          </nav>
        </div>
      </header>

      <main>
        {/* 1. Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
          <div className="animate-rise">
            <div className="label mb-5 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-uv" /> Private access · Founding cohort</div>
            <h1 className="text-[44px] font-semibold leading-[0.98] tracking-[-0.03em] sm:text-[64px]">
              Turn your audience into <span className="pop">real income</span> with finance offers that pay.
            </h1>
            <p className="mt-6 max-w-xl text-[18px] leading-relaxed text-muted">
              One application. Vetted offers like business registration, business banking and high-yield savings. Your own tracked links,
              your exact payout shown up front, and a dashboard that tells you what to post next.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/apply" className="btn-primary">Apply now</Link>
              <a href="#simulator" className="btn-ghost">Run the numbers</a>
            </div>
            <p className="mt-3 text-sm text-muted">Takes 3 minutes · {spotsLeft > 0 ? 'Founding cohort spots are limited' : 'Waitlist open'}</p>
            <p className="mt-6 text-sm text-muted">
              {featured.find((o) => o.netCents) ? <>Business Registration pays partners <b className="num text-fg">{fmt(featured.find((o) => o.netCents)!.netCents!)}</b> per approved signup, after our cut. </> : null}
              {spotsLeft > 0 ? `${spotsLeft} of ${cohort.cap} founding spots left.` : 'Founding cohort full. Join the waitlist.'}
            </p>
          </div>
          <div className="animate-rise [animation-delay:.15s]">
            <div className="glass relative p-5 sm:p-6">
              <div className="flex items-center justify-between"><div className="label">Your dashboard</div><Pill tone="good">Live</Pill></div>
              <div className="num mt-3 text-[40px] font-semibold">$4,165<span className="text-base text-muted">.00</span></div>
              <div className="text-sm text-muted">Net earnings this month · sample</div>
              <div className="mt-5 flex h-24 items-end gap-1.5" aria-hidden>
                {[30, 42, 38, 55, 48, 62, 58, 74, 66, 82, 77, 95].map((h, i) => <div key={i} className="flex-1 rounded-t bg-gradient-to-t from-uv to-iris" style={{ height: `${h}%` }} />)}
              </div>
              <div className="mt-5 space-y-2.5">
                {[['Business Registration', '+$490', 'Approved'], ['Business Checking', '+$45.50', 'Pending'], ['High-Yield Savings', '+$22.40', 'Pending']].map(([a, b, c]) => (
                  <div key={a} className="flex items-center justify-between rounded-xl border border-line/5 bg-card/70 px-3.5 py-2.5 text-sm">
                    <span>{a}</span><span className="flex items-center gap-2"><span className="num font-semibold">{b}</span><Pill tone={c === 'Approved' ? 'good' : 'warn'}>{c}</Pill></span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-[11px] text-muted">Preview with illustrative figures.</p>
            </div>
          </div>
        </section>

        {/* 2. How it works */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="How it works" title="Three steps from" pop="post" after="to payout." />
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              ['01', 'Apply and book a short call', 'Tell us about your audience. A 15-minute call with the partnerships team confirms the fit.'],
              ['02', 'Get your links and content kit', 'Every offer comes with your tracked link, QR code, hooks, scripts and approved disclosure wording.'],
              ['03', 'Post, track, get paid', 'See every click and conversion, which link works best, and exactly what you are owed.'],
            ].map(([n, t, b]) => (
              <div key={n} className="card">
                <div className="num text-sm text-uv">{n}</div>
                <h3 className="mt-3 text-lg font-semibold">{t}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{b}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Featured offers */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="Offers" title="Offers your audience" pop="already needs." sub={`Payouts shown are your share, after our ${cutPct}% cut. Offers without a confirmed payout show their rate inside.`} />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((o) => (
              <article key={o.slug} className="card flex flex-col">
                <div className="flex items-center justify-between"><span className="label">{o.vertical}</span><Pill>{o.payout_type}</Pill></div>
                <h3 className="mt-3 text-lg font-semibold">{o.name}</h3>
                <div className="mt-3">
                  {o.netCents != null
                    ? <><span className="num text-[30px] font-semibold">{fmt(o.netCents)}</span><span className="ml-1 text-sm text-muted">you earn per approval</span></>
                    : <span className="text-sm font-medium text-muted">Payout shown inside</span>}
                </div>
                <ul className="mt-4 space-y-1.5 text-sm text-muted">{o.points.slice(0, 3).map((p) => <li key={p} className="flex gap-2"><span className="text-uv">—</span>{p}</li>)}</ul>
              </article>
            ))}
            {locked > 0 && (
              <div className="card flex flex-col items-start justify-center bg-ink text-pearl">
                <div className="label !text-pearl/60">Private</div>
                <div className="mt-2 text-[30px] font-semibold">+ {locked} more offer{locked === 1 ? '' : 's'} inside</div>
                <p className="mt-2 text-sm text-pearl/70">Unlocked after approval.</p>
                <Link href="/apply" className="btn mt-5 bg-pearl text-ink hover:bg-white">Apply now</Link>
              </div>
            )}
          </div>
        </section>

        {/* 4. Simulator */}
        <section id="simulator" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="Earnings simulator" title="Run your" pop="own numbers." sub="Move the sliders. All math uses your net payout after our cut, on offers with a confirmed payout." />
          <div className="mt-10"><Simulator offers={simOffers} /></div>
        </section>

        {/* 5. Scenarios */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="Scenarios" title="What it can look like" pop="for you." />
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {(() => {
              const net = simOffers[0]?.netCents ?? 0;
              const rows: [string, string, number, number][] = [
                ['10K views a week', 'About 1% of viewers click your link: ~430 clicks a month.', 430, 0.01],
                ['100K followers', 'Bio link plus 3 stories a week: ~1,500 clicks a month.', 1500, 0.02],
                ['Going live 3x a week', 'A pinned link during lives: ~600 high-intent clicks a month.', 600, 0.03],
              ];
              return rows.map(([t, d, clicks, cvr]) => (
                <div key={t} className="card">
                  <h3 className="text-lg font-semibold">{t}</h3>
                  <p className="mt-2 text-sm text-muted">{d}</p>
                  <div className="mt-4 text-sm">{clicks.toLocaleString()} clicks × {(cvr * 100).toFixed(0)}% conversion × {net ? fmt(net) : 'your payout'}</div>
                  <div className="num mt-2 text-[26px] font-semibold">{net ? fmt(Math.round(clicks * cvr * net)) : '—'}<span className="text-sm text-muted">/mo</span></div>
                </div>
              ));
            })()}
          </div>
          <p className="mt-4 text-xs text-muted">Worked examples using one offer&apos;s net payout and assumed rates. Not a prediction or promise of earnings.</p>
        </section>

        {/* 6. Example dashboard */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="Inside" title="A dashboard that tells you" pop="what to post next." />
          <div className="mt-10"><ExampleDashboard /></div>
        </section>

        {/* 7. Why us */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="Why us" title="Built for creators," pop="not spreadsheets." />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Rates up front', 'You see what each offer pays you before you post. No applying blind, no guessing.'],
              ['One simple split', 'You keep 70%. Every offer shows your share in dollars.'],
              ['Status on every conversion', 'Pending, approved, paid or reversed, with the reason. No black box.'],
              ['One signup, many offers', 'No applying to each brand one by one.'],
              ['Content and compliance kit', 'Hooks, scripts and approved disclosure wording for every offer.'],
              ['A real human', 'A named partnerships contact, not a ticket queue.'],
            ].map(([t, b]) => (
              <div key={t} className="card"><h3 className="font-semibold">{t}</h3><p className="mt-2 text-sm leading-relaxed text-muted">{b}</p></div>
            ))}
          </div>
        </section>

        {/* 8. Tiers */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="Tiers" title="The more you grow," pop="the better it gets." />
          <div className="mt-10 grid gap-3 md:grid-cols-5">
            {tiers.map((t: any, i: number) => (
              <div key={t.name} className={`card ${i === tiers.length - 1 ? 'bg-ink text-pearl [&_.label]:text-pearl/60' : ''}`}>
                <div className="label">Tier {i + 1}</div>
                <div className="mt-2 font-semibold">{t.name}</div>
                <div className="num mt-1 text-sm opacity-70">{t.min_net_cents ? `${fmt(t.min_net_cents)}+ earned` : 'Start here'}</div>
                <p className="mt-3 text-sm opacity-80">{t.perk}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 9. FAQ */}
        <section className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
          <SectionTitle eyebrow="FAQ" title="Straight" pop="answers." />
          <div className="mt-10 space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="glass group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">{q}<span className="text-uv transition group-open:rotate-45">+</span></summary>
                <p className="mt-3 leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 10. Apply */}
        <section className="mx-auto max-w-6xl px-4 pb-28 pt-10 sm:px-6">
          <div className="glass relative overflow-hidden p-8 sm:p-14">
            <div className="label">Founding cohort: {cohort.cap} spots</div>
            <h2 className="mt-3 max-w-2xl text-[34px] font-semibold leading-tight tracking-tight sm:text-[48px]">Apply in 4 minutes, then <span className="pop">book your call</span> with the partnerships team.</h2>
            <p className="mt-4 max-w-xl text-muted">{spotsLeft > 0 ? `${spotsLeft} of ${cohort.cap} spots are still open.` : 'The founding cohort is full. Apply to join the waitlist.'}</p>
            <div className="mt-6"><Progress2 filled={cohort.filled} cap={cohort.cap} /></div>
            <Link href="/apply" className="btn-primary mt-8">Apply now</Link>
          </div>
        </section>
      </main>

      <LegalFooter brandName={brand.name} />

      {/* Sticky CTA (mobile) + floating booking icon */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/50 bg-pearl/85 p-3 backdrop-blur-xl sm:hidden">
        <Link href="/apply" className="btn-primary w-full">Apply now · 3 min</Link>
      </div>
      <Link href="/apply" aria-label="Book a call with the partnerships team" className="fixed bottom-6 right-6 z-40 hidden h-14 w-14 place-items-center rounded-full bg-ink text-pearl shadow-lift transition hover:scale-105 sm:grid">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" /></svg>
      </Link>
    </div>
  );
}

function Progress2({ filled, cap }: { filled: number; cap: number }) {
  return (
    <div className="flex max-w-md gap-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={filled} aria-label={`${filled} of ${cap} spots filled`}>
      {Array.from({ length: Math.min(cap, 30) }).map((_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < filled ? 'bg-uv' : 'bg-line/10'}`} />)}
    </div>
  );
}
