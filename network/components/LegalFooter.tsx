import Link from '@/components/AppLink';

const LINKS: [string, string][] = [
  ['/legal/disclosures', 'Advertiser & affiliate disclosure'],
  ['/legal/earnings', 'Earnings disclaimer'],
  ['/legal/terms', 'Terms of use'],
  ['/legal/privacy', 'Privacy policy'],
  ['/legal/partner-terms', 'Partner agreement'],
  ['/legal/ftc-guide', 'FTC disclosure guide'],
  ['/legal/cookies', 'Cookies'],
];

export function LegalFooter({ brandName }: { brandName: string }) {
  return (
    <footer className="border-t border-line/10 bg-pearl/60 pb-24 pt-12 backdrop-blur sm:pb-12 print:hidden">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {LINKS.map(([href, label]) => <Link key={href} href={href} className="hover:text-uv">{label}</Link>)}
          <Link href="/login" className="hover:text-uv">Partner login</Link>
        </nav>
        <div className="mt-6 grid gap-3 text-xs leading-relaxed text-muted md:grid-cols-3 md:gap-8">
          <p><b className="text-fg">Advertiser disclosure.</b> {brandName} is a creator network. We and our creator partners are paid by advertisers, directly or through affiliate networks, when people sign up for offers through partner links. This can influence which offers appear and where. We do not include every financial product on the market.</p>
          <p><b className="text-fg">Earnings disclaimer.</b> Figures on this site, including the simulator, examples and payout estimates, are illustrations, not promises. We do not guarantee any income. Results depend on your audience, content, effort and advertiser approval, and many partners earn less than the examples shown.</p>
          <p><b className="text-fg">Not financial advice.</b> Offers come from third-party financial companies that set their own terms, eligibility and rates, and make their own approval decisions. Creator partners must disclose their commission in every post, as FTC rules require.</p>
        </div>
        <p className="mt-6 text-xs text-muted">© {new Date().getFullYear()} {brandName}. All rights reserved. Brand names and logos belong to their respective owners.</p>
      </div>
    </footer>
  );
}
