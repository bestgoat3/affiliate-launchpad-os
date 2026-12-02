import { cohortWindow } from '@/lib/settings';
import { BatchCountdown } from '@/components/BatchCountdown';
import Link from '@/components/AppLink';
import { Mark } from '@/components/ui';
import ExampleDashboard from '@/components/ExampleDashboard';
import { LegalFooter } from '@/components/LegalFooter';
import { SourceIcon } from '@/components/SourceIcon';
import { BrandLogo } from '@/components/landing/BrandLogo';
import CategoryExplorer from '@/components/landing/CategoryExplorer';
import EstimateSimulator from '@/components/landing/EstimateSimulator';
import { Reveal, CountUp, RevealScript } from '@/components/landing/Motion';
import LiveTicker from '@/components/landing/LiveTicker';
import { GlassOrbit } from '@/components/illustrations/GlassOrbit';
import { I } from '@/components/landing/Icons';
import { landingData } from '@/lib/public';
import { landingCatalogLive, EPC_CATEGORIES, netEpcRange } from '@/lib/landing-catalog';
import { fmt } from '@/lib/money';
import { swr } from '@/lib/swr';
import { JsonLd } from '@/components/JsonLd';
import { getBookingSettings } from '@/lib/booking/service';
import { organizationLd, websiteLd, faqLd, GUIDES } from '@/lib/seo';

export const dynamic = 'force-dynamic';

const LANDING_TITLE = 'Noblevant · The Creator Affiliate Network for Finance Offers';
const LANDING_DESC = 'One application unlocks 100+ vetted finance affiliate offers from American Express, Chase, SoFi and ZenBusiness. Tracked links, live clicks, payouts shown up front.';
const OG_IMG = { url: '/og.png', width: 1200, height: 630, alt: 'Get paid like a partner, not a promo code.' };
export const metadata = {
  title: { absolute: LANDING_TITLE },
  description: LANDING_DESC,
  alternates: { canonical: '/' },
  keywords: ['finance affiliate programs', 'creator affiliate network', 'high paying affiliate programs', 'affiliate programs for creators', 'credit card affiliate programs', 'business affiliate programs', 'influencer affiliate network'],
  openGraph: { title: LANDING_TITLE, description: LANDING_DESC, url: '/', type: 'website', images: [OG_IMG] },
  twitter: { card: 'summary_large_image', title: LANDING_TITLE, description: LANDING_DESC, images: ['/og.png'] },
};

const faq = (mins: number): [string, string][] => [
  ['How much can I earn?', "It depends on your audience, your content and the offers you pick, and anyone who promises a number is guessing. What we promise is clarity: every offer shows exactly what you earn per approved action before you post, and the estimator above uses the network's real earnings per click, not a best case."],
  ['What exactly do I get paid for?', 'An approved action, defined per offer: a completed business registration, an approved card, a funded account, a qualified lead. Each offer card spells out what counts before you post.'],
  ['When do I get paid?', "Revenue posts to your dashboard the next morning, matched line by line to the advertiser network. Approved earnings are paid net 30: on the 30th of the month after they're earned (December earnings pay on January 30). Your dashboard shows the status of every conversion and your next payout date."],
  ['Why would a conversion be declined or reversed?', "The person didn't finish, didn't qualify, or was a duplicate. Every reversal shows in your dashboard with its status, and you can ask us to review it."],
  ['Do I need a big following?', "No. Fit beats size. A few thousand people who trust you on money, business or side hustles will usually out-earn a big general audience. We review audience fit, not follower counts."],
  ['Is this legit? How is it different from other affiliate networks?', "You apply once, not brand by brand. Payouts are shown before you post, every click is tracked live by platform, and revenue is matched to the advertiser network's report every morning, so your numbers aren't a black box. A named person on the partnerships team answers your questions."],
  ['Does it cost anything?', 'No. There are no fees to apply, join or stay. You get paid from the advertiser payout on approved actions.'],
  ['Do I have to disclose that I earn money?', 'Yes. FTC rules require a clear disclosure such as "I may earn a commission if you sign up through my link." Every offer comes with approved wording you can copy.'],
  ["What can't I say about these offers?", "Don't promise approval, rates you haven't confirmed, or debt and credit results. Don't call anything free money or risk-free. Each offer has a short do and don't guide."],
  ['Why an application and a call?', `The network is invite-only to keep offer quality and advertiser trust high. The call is ${mins} minutes to match you to the right offers and get you set up.`],
  ['Who do I contact if something looks wrong?', 'A real person on the partnerships team. Message us from your dashboard; we aim to reply within one business day.'],
];

const steps = (mins: number) => [
  { n: '01', icon: I.apply, t: 'Apply in three minutes', b: `Tell us who you reach and what you make. Pick a time for a ${mins}-minute fit call before you leave the page.` },
  { n: '02', icon: I.link, t: 'Get your links and kit', b: 'Approved creators get a tracked link for every offer, a personal creator page, QR codes, proven hooks and copy-paste disclosures.' },
  { n: '03', icon: I.payout, t: 'Post, track, get paid', b: 'Clicks show up live. Revenue posts the next morning, matched to the advertiser network. Approved earnings pay out on schedule.' },
];

const COMPARE: [string, boolean, boolean][] = [
  ['Payout shown before you post', true, false],
  ['One application for every offer', true, false],
  ['Live clicks by platform (TikTok, Instagram, YouTube…)', true, false],
  ['Revenue matched to the network every morning', true, false],
  ['Status and reason on every conversion', true, false],
  ['Your own branded creator page', true, false],
  ['A named human, not a ticket queue', true, false],
];

export default async function Landing() {
  // Cached in-process (stale-while-revalidate, 60 s): the landing page does no database work per visit, and a slow
  // database never delays or blanks it once it has rendered once.
  const { brand, cohort, tiers, cutPct, mins, cat } = await swr('landing', async () => {
    const d = await landingData();
    const [m, c] = await Promise.all([getBookingSettings().then((b) => b.slot_minutes).catch(() => 15), landingCatalogLive(Math.round(d.cutPct * 100))]);
    return { ...d, mins: m, cat: c };
  }, { ttlMs: 60_000, timeoutMs: 6000 });
  const FAQ = faq(mins);
  const STEPS = steps(mins);
  // Progress bar: at most 30 segments, scaled to the cap so a large cohort isn't shown as nearly full.
  const segments = Math.max(0, Math.min(cohort.cap, 30));
  const litSegments = cohort.cap > 0 && cohort.filled > 0 ? Math.max(1, Math.round((Math.min(cohort.filled, cohort.cap) / cohort.cap) * segments)) : 0;
  const cutBps = Math.round(cutPct * 100);
  const spotsLeft = Math.max(0, cohort.cap - cohort.filled);
  const win = cohortWindow();
  const weekLeft = Math.max(0, (cohort.weekCap ?? 25) - (cohort.weekFilled ?? 0));
  const featured = cat.featured;
  const moreInside = Math.max(0, cat.totals.offers - featured.length);
  const wall = cat.logoWall.slice(0, 28);
  const rowA = wall.filter((_, i) => i % 2 === 0);
  const rowB = wall.filter((_, i) => i % 2 === 1);
  const simCats = EPC_CATEGORIES.map((c) => ({ key: c.key, name: c.name, example: c.example, netEpc: netEpcRange(cutBps, c.gross) }));
  const brandsLine = ['American Express', 'Chase', 'SoFi', 'ZenBusiness', 'LegalZoom'].join(', ');

  return (
    <div className="grain relative overflow-x-clip">
      <Backdrop />
      <JsonLd data={[organizationLd(brand.name, `partners@${brand.domain ?? 'noblevant.com'}`), websiteLd(brand.name), faqLd(FAQ)]} />

      {/* Nav */}
      <header className="sticky top-0 z-50 px-4 pt-3 sm:px-6">
        {/* Soft fade behind the pill on phones so scrolling content never collides with it. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[88px] bg-gradient-to-b from-pearl via-pearl/90 via-70% to-transparent sm:hidden" />
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full border border-white/80 bg-white/85 pl-4 pr-2 shadow-[0_1px_0_rgba(255,255,255,.9)_inset,0_10px_30px_-18px_rgba(14,11,26,.35)] backdrop-blur-xl">
          <Link href="/" className="inline-flex items-center gap-2.5 font-semibold tracking-tight"><Mark name={brand.name} size={30} /><span className="text-[16px]">{brand.name}</span></Link>
          <nav className="hidden items-center gap-1 text-[14px] text-fg/70 md:flex" aria-label="Sections">
            {[['#offers', 'Offers'], ['#earnings', 'Earnings'], ['#how', 'How it works'], ['#faq', 'FAQ']].map(([h, l]) => (
              <a key={h} href={h} className="rounded-full px-3 py-1.5 transition hover:bg-white hover:text-fg">{l}</a>
            ))}
          </nav>
          <div className="flex items-center gap-1.5">
            <Link href="/login" className="hidden rounded-full px-3.5 py-2 text-[14px] font-medium text-fg/75 hover:text-fg sm:inline-flex">Log in</Link>
            <Link href="/apply" className="btn-primary btn-sm !min-h-[40px] !px-4">Apply now</Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 items-center gap-14 lg:grid-cols-[1.08fr_1fr]">
            <div>
              <Reveal instant>
                <span className="eyebrow"><span className="pulse-dot h-1.5 w-1.5 rounded-full bg-uv" />{weekLeft > 0 ? `Only ${weekLeft} spots left this week` : 'Final spots this week'} · closes in <BatchCountdown /></span>
              </Reveal>
              <Reveal instant delay={60}>
                <h1 className="display mt-6 text-ink">Get paid like a <span className="pop pr-1">partner,</span> not a promo code.</h1>
              </Reveal>
              <Reveal instant delay={120}>
                <p className="lede mt-6 max-w-[34rem] text-fg/70">
                  One application unlocks {cat.totals.offers} vetted finance affiliate offers from brands like {brandsLine}. You see the payout
                  before you post, every click shows up live, and single approved actions pay up to <b className="font-semibold text-fg">{fmt(cat.totals.maxNetCents)}</b>.
                </p>
              </Reveal>
              <Reveal instant delay={180}>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link href="/apply" className="btn-primary group !min-h-[52px] !px-7 !text-[16px]">Apply now <I.arrow className="h-4 w-4 transition group-hover:translate-x-0.5" /></Link>
                  <a href="#offers" className="btn-ghost !min-h-[52px] !px-6 !text-[16px]">See the offers</a>
                </div>
                <p className="mt-4 text-[13px] text-muted">Takes 3 minutes. No fees, no minimum following.</p>
              </Reveal>
            </div>
            <Reveal instant delay={150}><HeroVisual /></Reveal>
          </div>

          {/* Proof row */}
          <Reveal delay={100}>
            <dl className="mt-16 grid grid-cols-2 overflow-hidden rounded-[22px] border border-white/80 bg-white/50 backdrop-blur-xl md:grid-cols-4">
              {[
                [<CountUp key="a" to={cat.totals.offers} />, 'Vetted offers'],
                [<CountUp key="b" to={cat.totals.brands} />, 'Advertiser brands'],
                [<CountUp key="c" to={cat.totals.maxNetCents / 100} prefix="$" />, 'Top payout per action'],
                ['Next day', 'Revenue matched to the network'],
              ].map(([v, l], i) => (
                <div key={i} className={`px-5 py-6 sm:px-7 ${i % 2 ? 'border-l border-line/[.07]' : ''} ${i > 1 ? 'border-t border-line/[.07] md:border-t-0' : ''} ${i === 2 ? 'md:border-l' : ''}`}>
                  <dd className="fig text-[32px] font-semibold sm:text-[40px]">{v}</dd>
                  <dt className="mt-1 text-[13px] text-muted">{l}</dt>
                </div>
              ))}
            </dl>
          </Reveal>
        </section>

        {/* Logo wall */}
        <section aria-label="Advertisers in the network" className="py-6">
          <h2 className="mb-6 text-center text-[13px] font-medium text-muted">Finance brands your audience already knows and trusts</h2>
          <div className="mask-x space-y-3 overflow-hidden">
            {[rowA, rowB].map((row, r) => (
              <div key={r} className={`marquee ${r ? 'marquee-rev' : ''}`} style={{ ['--dur' as string]: `${70 + r * 12}s` }}>
                {[...row, ...row].map((b, i) => (
                  <div key={i} className="mx-1.5 flex items-center gap-3 rounded-full border border-white/80 bg-white/60 py-2 pl-2 pr-5 grayscale transition hover:grayscale-0" aria-hidden={i >= row.length}>
                    <BrandLogo name={b.name} domain={b.domain} size={30} />
                    <span className="whitespace-nowrap text-[14px] font-medium text-fg/75">{b.name}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>

        {/* Top payouts */}
        <section id="offers" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-24 sm:px-6">
          <SectionHead eyebrow="Top payouts" title="Real offers. Real" pop="payouts." sub="What you take home per approved action, shown up front. No guessing, no applying brand by brand." />
          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((o, i) => (
              <Reveal key={o.name + i} as="article" delay={(i % 3) * 70} className="lux lift flex min-w-0 flex-col p-6">
                <div className="flex items-start justify-between gap-3">
                  <BrandLogo name={o.name} domain={o.domain} size={48} />
                  <span className="rounded-full border border-line/10 bg-white/70 px-2.5 py-1 text-[12px] font-medium text-fg/70">{o.vertical.replace(' Services', '')}</span>
                </div>
                <h3 className="mt-5 text-[19px] font-semibold tracking-tight">{o.name}</h3>
                <p className="text-[13px] text-muted">{o.action}</p>
                <div className="mt-6 flex items-end justify-between gap-3 border-t border-line/[.07] pt-5">
                  <div>
                    <div className="text-[12px] text-muted">You earn</div>
                    <div className="fig text-[36px] font-semibold leading-none">{fmt(o.netCents!)}</div>
                  </div>
                  <div className="text-right text-[12px] text-muted">5 a month<br /><span className="num font-semibold text-fg">{fmt(o.netCents! * 5)}</span></div>
                </div>
              </Reveal>
            ))}
            <Reveal as="article" className="lux-ink flex flex-col justify-between p-7 sm:col-span-2 lg:col-span-3 lg:flex-row lg:items-center">
              <div className="flex items-start gap-5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/5"><I.lock className="h-5 w-5 text-iris" /></span>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-label text-pearl/55">Private catalog</div>
                  <div className="mt-2 text-[34px] font-semibold leading-none tracking-[-0.035em] sm:text-[44px]">+{moreInside} more offers inside</div>
                  <p className="mt-3 max-w-xl text-[15px] text-pearl/65">Across {cat.totals.verticals} categories: credit cards, small business loans, credit repair, gold IRAs, banking, insurance and more. Unlocked after approval.</p>
                </div>
              </div>
              <Link href="/apply" className="btn mt-6 shrink-0 bg-pearl !px-6 text-ink hover:bg-white lg:mt-0">Apply to unlock</Link>
            </Reveal>
          </div>
        </section>

        {/* Category explorer */}
        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <SectionHead eyebrow="Explore" title="Every category your audience" pop="asks about." />
          <Reveal className="mt-10"><CategoryExplorer verticals={cat.verticals.map((v) => ({ key: v.key, name: v.name.replace(' Services', ''), upToNetCents: v.upToNetCents, count: v.count, companies: v.companies }))} /></Reveal>
        </section>

        {/* How it works */}
        <section id="how" className="relative scroll-mt-24 border-y border-line/[.06] bg-white/35 py-24 overflow-hidden">
          <GlassOrbit className="pointer-events-none absolute -right-32 -top-24 hidden h-[520px] w-[520px] opacity-80 lg:block" />
          <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
            <SectionHead eyebrow="How it works" title="From application to" pop="first payout." />
            <ol className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <Reveal as="li" key={s.n} delay={i * 90} className="lux min-w-0 p-6 sm:p-7">
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-ink text-pearl"><s.icon className="h-5 w-5" /></span>
                    <span className="num text-[13px] text-fg/35">{s.n}</span>
                  </div>
                  <h3 className="mt-6 text-[20px] font-semibold tracking-tight">{s.t}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.b}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* Estimator */}
        <section id="earnings" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-24 sm:px-6">
          <SectionHead eyebrow="Earnings estimate" title="See what your clicks are" pop="worth." sub="Pick a category and your monthly link clicks. The math uses the network's real average earnings per click, as your take-home." />
          <Reveal className="mt-12"><EstimateSimulator categories={simCats} /></Reveal>
        </section>

        {/* Creator tools */}
        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <SectionHead eyebrow="Your toolkit" title="Built like a fintech," pop="made for creators." />
          <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-6">
            <Reveal className="lux min-w-0 p-6 sm:p-7 md:col-span-4">
              <Tool icon={I.link} t="Tracked links on our domain" b="A clean link for every offer, plus unlimited sub-links per platform, story or ad set. Each one tracked on its own." />
              <div className="mt-6 space-y-2">
                {[['TikTok bio', 'zenbusiness', 'tiktok'], ['IG story', 'sofi/ig-story', 'instagram'], ['YouTube', 'amex/yt', 'youtube']].map(([l, u, s]) => (
                  <div key={l} className="flex min-w-0 items-center gap-3 rounded-xl border border-line/[.07] bg-white/70 px-3.5 py-2.5 text-[13px]">
                    <SourceIcon source={s} size={16} className="shrink-0 text-fg/70" />
                    <span className="w-[4.5rem] shrink-0 font-medium sm:w-20">{l}</span>
                    <span className="num flex min-w-0 flex-1 text-[12px] text-fg/55 sm:text-[13px]" title={`go.noblevant.com/you/${u}`}><span className="truncate">go.noblevant.com/you/</span><span className="shrink-0 text-fg/75">{u}</span></span>
                  </div>
                ))}
              </div>
            </Reveal>
            <Reveal delay={80} className="lux-ink min-w-0 p-6 sm:p-7 md:col-span-2">
              <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/10 bg-white/5"><I.pulse className="h-5 w-5 text-aqua" /></span>
              <h3 className="mt-6 text-[20px] font-semibold tracking-tight">Clicks, live</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-pearl/65">Every click lands on your dashboard the moment it happens, with the platform it came from.</p>
              <div className="mt-6 flex flex-wrap gap-2">
                {['tiktok', 'instagram', 'youtube', 'x', 'facebook', 'snapchat', 'email', 'google'].map((s) => (
                  <span key={s} className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5"><SourceIcon source={s} size={16} className="text-pearl/85" /></span>
                ))}
              </div>
            </Reveal>
            <Reveal className="lux min-w-0 p-6 sm:p-7 md:col-span-2">
              <Tool icon={I.page} t="Your creator page" b="A polished page with your photo, handles and every offer, ready for your link-in-bio." />
            </Reveal>
            <Reveal delay={60} className="lux min-w-0 p-6 sm:p-7 md:col-span-2">
              <Tool icon={I.shield} t="Matched to the cent" b="Revenue posts the next morning and is reconciled against the advertiser network's own report." />
            </Reveal>
            <Reveal delay={120} className="lux min-w-0 p-6 sm:p-7 md:col-span-2">
              <Tool icon={I.chart} t="Insights that pay" b="Plain-English tips from your own data: which link, platform and offer earns the most." />
            </Reveal>
          </div>
        </section>

        {/* Example dashboard */}
        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <SectionHead eyebrow="Inside the dashboard" title="Know exactly what to" pop="post next." />
          <Reveal className="mt-10 min-w-0"><ExampleDashboard /></Reveal>
          
        </section>

        {/* Compare */}
        <section className="mx-auto max-w-4xl px-4 pb-24 sm:px-6">
          <SectionHead eyebrow="Why creators switch" title="Not another" pop="affiliate network." center />
          <Reveal className="lux mt-10 overflow-hidden">
            <table className="w-full table-fixed text-left text-[14px] sm:text-[15px]">
              <colgroup><col /><col className="w-[92px] sm:w-40" /><col className="w-[92px] sm:w-40" /></colgroup>
              <thead>
                <tr className="border-b border-line/[.07] text-[11px] uppercase tracking-wide text-muted sm:text-[12px] sm:tracking-label">
                  <th className="py-4 pl-5 pr-2 font-semibold sm:px-7">What you get</th>
                  <th className="px-1 py-4 text-center font-semibold text-ink sm:px-3"><span className="block truncate">{brand.name}</span></th>
                  <th className="px-1 py-4 pr-4 text-center font-semibold sm:px-3 sm:pr-7">Typical network</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map(([t, us, them]) => (
                  <tr key={t} className="border-b border-line/[.05] last:border-0">
                    <td className="py-4 pl-5 pr-2 sm:px-7">{t}</td>
                    <td className="px-1 py-4 text-center sm:px-3">{us ? <I.check className="mx-auto h-5 w-5 text-uv" /> : <I.minus className="mx-auto h-5 w-5 text-fg/25" />}</td>
                    <td className="px-1 py-4 pr-4 text-center sm:px-3 sm:pr-7">{them ? <I.check className="mx-auto h-5 w-5 text-fg/40" /> : <I.minus className="mx-auto h-5 w-5 text-fg/25" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>
        </section>

        {/* Tiers */}
        <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
          <SectionHead eyebrow="Partner tiers" title="Grow your earnings," pop="unlock more." />
          <div className="mt-12 grid grid-cols-1 gap-3 md:grid-cols-5">
            {tiers.map((t: any, i: number) => (
              <Reveal key={t.name} delay={i * 60} className={`${i === tiers.length - 1 ? 'lux-ink' : 'lux'} flex min-w-0 flex-col p-6`}>
                <span className={`num text-[12px] ${i === tiers.length - 1 ? 'text-pearl/50' : 'text-fg/40'}`}>0{i + 1}</span>
                <div className="mt-5 text-[18px] font-semibold tracking-tight">{t.name}</div>
                <div className={`num mt-1 text-[13px] ${i === tiers.length - 1 ? 'text-pearl/60' : 'text-muted'}`}>{t.min_net_cents ? `${fmt(t.min_net_cents)}+ earned` : 'Where everyone starts'}</div>
                <p className={`mt-4 text-[14px] leading-relaxed ${i === tiers.length - 1 ? 'text-pearl/75' : 'text-fg/70'}`}>{publicPerk(t.perk)}</p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-24 sm:px-6">
          <SectionHead eyebrow="FAQ" title="Straight" pop="answers." center />
          <div className="mt-10 space-y-2.5">
            {FAQ.map(([q, a]) => (
              <details key={q} className="lux group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[16px] font-medium">
                  {q}
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line/10 text-uv transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-28 sm:px-6">
          <Reveal className="lux-ink p-8 sm:p-14">
            <GlassOrbit tone="dark" className="pointer-events-none absolute -right-40 -top-40 h-[560px] w-[560px] opacity-70" />
            <div className="relative grid grid-cols-1 items-end gap-10 lg:grid-cols-[1.3fr_1fr]">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-label text-pearl/55">{win.month} cohort · {cohort.cap} creators · closes {win.closes}</div>
                <h2 className="h2x mt-4">Your audience is already asking. <span className="font-serif font-normal italic text-iris">Get paid for it.</span></h2>
                <p className="mt-5 max-w-lg text-[16px] text-pearl/70">Apply in three minutes, book a {mins}-minute call, and get your links the same day you&apos;re approved.</p>
              </div>
              <div>
                <div className="flex items-baseline justify-between text-[14px]"><span className="text-pearl/60">Spots filled</span><span className="num font-semibold">{cohort.filled} / {cohort.cap}</span></div>
                <div className="mt-3 flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={cohort.cap} aria-valuenow={cohort.filled} aria-label={`${cohort.filled} of ${cohort.cap} spots filled`}>
                  {Array.from({ length: segments }).map((_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < litSegments ? 'bg-iris' : 'bg-white/10'}`} />)}
                </div>
                <Link href="/apply" className="btn mt-7 w-full !min-h-[54px] bg-pearl text-[16px] text-ink hover:bg-white">{spotsLeft > 0 ? 'Claim your spot' : 'Apply for a final spot'} <I.arrow className="h-4 w-4" /></Link>
                <p className="mt-3 text-center text-[12px] text-pearl/50">This week&apos;s batch closes in <BatchCountdown />. No fees, no minimum following.</p>
              </div>
            </div>
          </Reveal>
        </section>
      </main>
      <RevealScript />

      <nav aria-label="Guides" className="mx-auto max-w-6xl px-4 pb-2 pt-10 sm:px-6">
        <h2 className="label">Creator guides</h2>
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[14px]">
          {GUIDES.map((g) => <li key={g.path}><Link href={g.path} className="text-fg/75 underline-offset-4 hover:text-uv hover:underline">{g.label}</Link></li>)}
        </ul>
      </nav>
      <LegalFooter brandName={brand.name} />

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/60 bg-pearl/85 p-3 backdrop-blur-xl sm:hidden">
        <Link href="/apply" className="btn-primary w-full !min-h-[50px]">Apply now · 3 min</Link>
      </div>
      <Link href="/apply" aria-label="Apply and book a call with the partnerships team" className="fixed bottom-6 right-6 z-40 hidden h-14 w-14 place-items-center rounded-full bg-ink text-pearl shadow-lift transition hover:scale-105 sm:grid">
        <I.calendar className="h-5 w-5" />
      </Link>
    </div>
  );

  function HeroVisual() {
    const tickerCos = featured.filter((c) => c.netCents).map((c) => ({ name: c.name, domain: c.domain, netCents: c.netCents! }));
    return (
      <div className="relative mx-auto max-w-[520px] lg:ml-auto">
        <div className="lux p-6 sm:p-7">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-fg/70">Net earnings · this month</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-aqua/60 px-2.5 py-1 text-[12px] font-medium text-[#06463a]"><span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#0F7B5F]" />Live</span>
          </div>
          <div className="fig mt-3 text-[50px] font-semibold leading-none tracking-[-0.045em]"><CountUp to={8412.6} prefix="$" decimals={2} duration={1800} /></div>
          <div className="mt-1 text-[13px] text-good">▲ 38% vs last month</div>
          <svg viewBox="0 0 480 120" className="mt-5 h-[110px] w-full" aria-hidden>
            <defs>
              <linearGradient id="hv" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#5B2EFF" stopOpacity=".28" /><stop offset="1" stopColor="#5B2EFF" stopOpacity="0" /></linearGradient>
            </defs>
            <path d="M0 98 C40 92 60 96 90 84 S140 70 170 74 S220 58 250 52 S300 60 330 40 S390 30 420 22 S460 14 480 8 L480 120 L0 120 Z" fill="url(#hv)" />
            <path className="draw" d="M0 98 C40 92 60 96 90 84 S140 70 170 74 S220 58 250 52 S300 60 330 40 S390 30 420 22 S460 14 480 8" fill="none" stroke="#5B2EFF" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <div className="mt-4"><LiveTicker companies={tickerCos} /></div>
          <p className="mt-4 text-[11px] text-muted">Illustrative preview, not a real partner&apos;s results.</p>
        </div>
        <div className="floaty absolute -left-4 top-[250px] hidden items-center gap-2.5 rounded-2xl border border-white/80 bg-white/90 px-3.5 py-2.5 shadow-[0_18px_40px_-18px_rgba(14,11,26,.35)] backdrop-blur-xl sm:flex lg:-left-14">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-ink text-pearl"><SourceIcon source="tiktok" size={15} /></span>
          <div className="text-[12px] leading-tight"><div className="font-semibold">New click from TikTok</div><div className="text-muted">bio link · just now</div></div>
        </div>
        <div className="floaty absolute -bottom-5 -right-2 hidden items-center gap-2.5 rounded-2xl border border-white/80 bg-white/85 px-3.5 py-2.5 shadow-[0_18px_40px_-18px_rgba(14,11,26,.35)] backdrop-blur-xl [animation-delay:-3s] sm:flex lg:-right-8">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-uv text-white"><I.check className="h-4 w-4" /></span>
          <div className="text-[12px] leading-tight"><div className="font-semibold">Revenue matched</div><div className="text-muted">to the network report</div></div>
        </div>
      </div>
    );
  }
}

/** Public tier perks never mention cut percentages. */
function publicPerk(perk: string): string {
  if (!/cut|%/i.test(perk)) return perk;
  if (/every offer/i.test(perk)) return 'Higher payouts on every offer, plus a direct line to the team.';
  return 'Higher payouts on your top offer, plus priority support.';
}

function SectionHead({ eyebrow, title, pop, sub, center = false }: { eyebrow: string; title: string; pop: string; sub?: string; center?: boolean }) {
  return (
    <Reveal className={center ? 'text-center' : ''}>
      <div className={`label flex items-center gap-3 ${center ? 'justify-center' : ''}`}><span className="h-px w-6 bg-uv/60" />{eyebrow}</div>
      <h2 className={`h2x mt-4 max-w-3xl text-ink ${center ? 'mx-auto' : ''}`}>{title} <span className="pop">{pop}</span></h2>
      {sub && <p className={`lede mt-4 max-w-2xl text-fg/65 ${center ? 'mx-auto' : ''}`}>{sub}</p>}
    </Reveal>
  );
}

function Tool({ icon: Icon, t, b }: { icon: (p: { className?: string }) => React.ReactNode; t: string; b: string }) {
  return (
    <>
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-ink text-pearl"><Icon className="h-5 w-5" /></span>
      <h3 className="mt-6 text-[20px] font-semibold tracking-tight">{t}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{b}</p>
    </>
  );
}

/** Quiet, anchored light — not floating blobs. Hairline grid fades out under the hero. */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[1600px]">
      <div className="hair absolute inset-0 [mask-image:radial-gradient(70%_45%_at_50%_0%,#000_20%,transparent_75%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(60%_40%_at_85%_8%,rgba(201,184,255,.55),transparent_70%),radial-gradient(45%_35%_at_8%_18%,rgba(255,210,176,.45),transparent_70%),radial-gradient(50%_30%_at_50%_60%,rgba(184,240,230,.30),transparent_70%)]" />
    </div>
  );
}
