import { GuideShell, CategoryTable } from '@/components/marketing/GuideShell';
import { guideData, rowsFor, GUIDES_UPDATED, BUSINESS_VERTICALS } from '@/lib/guides';
import { fmt } from '@/lib/money';

export const dynamic = 'force-dynamic';

const PATH = '/guides/business-affiliate-programs';
const TITLE = 'Business Affiliate Programs: LLC, Banking & Loans (2026)';
const DESC = 'LLC formation, business banking, small business loans and insurance affiliate programs, with payouts per approved action and how to promote them.';

export const metadata = {
  title: { absolute: TITLE },
  description: DESC,
  alternates: { canonical: PATH },
  openGraph: { title: TITLE, description: DESC, url: PATH, type: 'article', images: ['/og.png'] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESC, images: ['/og.png'] },
};

export default async function Page() {
  const { brand, cat } = await guideData();
  const biz = cat.verticals.filter((v) => BUSINESS_VERTICALS.test(v.name));
  const llc = biz.find((v) => /registration|llc/i.test(v.name));
  return (
    <GuideShell brandName={brand.name} path={PATH} crumb="Business affiliate programs" eyebrow="Creator guide · 2026"
      title="Business affiliate programs for" pop="entrepreneur audiences." updated={GUIDES_UPDATED} description={DESC}
      intro="If your audience talks about side hustles, starting a business or growing one, business offers are the best fit you can promote. People need an LLC, a business account, insurance and funding in roughly that order, and each step pays.">
      <h2>Business affiliate payouts by category</h2>
      <CategoryTable rows={rowsFor(biz.length ? biz : cat.verticals)} />

      <h2>LLC and business formation affiliate programs</h2>
      <p>
        Formation services pay when someone completes an order to register a business. It is a natural first step for any side-hustle audience, and it pays well:
        {llc ? <> up to {fmt(llc.upToNetCents)} per approved registration in our catalog.</> : ' some programs pay hundreds of dollars per approved registration.'}
        {' '}Content that walks through the process, like &ldquo;how I registered my LLC in one afternoon&rdquo;, converts best.
      </p>

      <h2>Business banking and loans</h2>
      <p>
        Once a business exists it needs a bank account, then often funding. Business checking programs pay per opened account; small business loan programs pay per qualified lead
        or funded loan, and funded loans can pay four figures. Promote funding only to audiences with operating businesses, and never promise approval.
      </p>

      <h2>A simple content path that converts</h2>
      <ol>
        <li>Video 1: why you should register your business (liability, taxes, credibility) with your formation link.</li>
        <li>Video 2: the account you opened the day the LLC was approved, with your business banking link.</li>
        <li>Video 3: how you protect and fund it (insurance, financing), with the matching links.</li>
      </ol>
      <p>Each step answers the question the last one created, so viewers move through the path on their own.</p>

      <h2>Frequently asked questions</h2>
      <h3>Do I need to own a business to promote business offers?</h3>
      <p>No, but your audience should be people starting or running one. Share what you actually use, and disclose every affiliate link.</p>
      <h3>Which business offer should I start with?</h3>
      <p>Start with formation. It is the first need in the journey and the easiest to explain.</p>
    </GuideShell>
  );
}
