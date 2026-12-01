import Link from '@/components/AppLink';
import { GuideShell } from '@/components/marketing/GuideShell';
import { guideData, GUIDES_UPDATED } from '@/lib/guides';

export const dynamic = 'force-dynamic';

const PATH = '/how-it-works';
const TITLE = 'How Noblevant Works: Affiliate Marketing for Creators';
const DESC = 'Apply once, get tracked links for every offer, post with approved disclosures, and get paid for approved actions. The full creator playbook.';

export const metadata = {
  title: { absolute: TITLE },
  description: DESC,
  alternates: { canonical: PATH },
  openGraph: { title: TITLE, description: DESC, url: PATH, type: 'article', images: ['/og.png'] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESC, images: ['/og.png'] },
};

export default async function Page() {
  const { brand, cat } = await guideData();
  return (
    <GuideShell brandName={brand.name} path={PATH} crumb="How it works" eyebrow="The creator playbook"
      title="How affiliate marketing works here," pop="step by step." updated={GUIDES_UPDATED} description={DESC}
      intro={`Affiliate marketing means earning a payout when someone you refer takes an action, like opening an account. ${brand.name} gives you ${cat.totals.offers} finance offers through one application, the tracking to see what works, and the guardrails to do it the right way.`}>
      <h2>1. Apply once</h2>
      <p>
        The <Link href="/apply">application</Link> takes about three minutes: your platforms, audience, content style and goals. Then you pick a time for a 15-minute fit call.
        The network is invite-only to keep advertiser trust and payouts high.
      </p>

      <h2>2. Get your links and creator page</h2>
      <p>
        Once approved, you finish a short onboarding: partner agreement, a five-question disclosure check, and your offer picks. You get a tracked link for every offer,
        unlimited labeled sub-links (bio, stories, each video), QR codes, and your own creator page that lists your offers.
      </p>

      <h2>3. Post with the right disclosure</h2>
      <p>
        Every offer comes with hooks, what counts as a conversion, and do&apos;s and don&apos;ts. Disclose every link. The <Link href="/legal/ftc-guide">FTC guide</Link> has wording per platform.
      </p>

      <h2>4. Watch clicks live, revenue next morning</h2>
      <p>
        Clicks show up on your dashboard as they happen, with the app or site they came from. Revenue posts the next morning, matched line by line to the advertiser network&apos;s report,
        so your numbers line up with what the advertiser pays.
      </p>

      <h2>5. Get paid</h2>
      <p>
        Conversions move from pending to approved once the advertiser confirms them, and approved earnings are paid on the payout schedule. Every conversion shows its status.
      </p>

      <h2>New to affiliate marketing?</h2>
      <ul>
        <li>Start with one offer that fits your audience, and post about it three times in a week.</li>
        <li>Teach first, link second: explain the problem the offer solves.</li>
        <li>Use a separate link per placement so you can see what works.</li>
        <li>Read <Link href="/guides/finance-affiliate-programs">finance affiliate programs, ranked by payout</Link> to pick your first category.</li>
      </ul>
    </GuideShell>
  );
}
