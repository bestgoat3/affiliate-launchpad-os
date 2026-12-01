import Link from 'next/link';

export function LegalFooter({ brandName }: { brandName: string }) {
  return (
    <footer className="border-t border-line/10 bg-pearl/60 pb-24 pt-12 backdrop-blur sm:pb-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link href="/legal/disclosures" className="hover:text-uv">Advertiser &amp; affiliate disclosure</Link>
          <Link href="/legal/disclosures#earnings" className="hover:text-uv">Earnings disclaimer</Link>
          <Link href="/legal/terms" className="hover:text-uv">Terms</Link>
          <Link href="/legal/privacy" className="hover:text-uv">Privacy</Link>
          <Link href="/legal/partner-terms" className="hover:text-uv">Partner terms</Link>
          <Link href="/login" className="hover:text-uv">Partner login</Link>
        </div>
        <div className="mt-6 space-y-3 text-xs leading-relaxed text-muted">
          <p><b>Advertiser disclosure.</b> {brandName} is a creator network. We and our partners are paid by advertisers, through affiliate networks, when people sign up for offers through partner links. This can influence which offers appear. We do not review or include every financial product on the market.</p>
          <p><b>Earnings disclaimer.</b> Figures on this site, including the simulator, scenarios and example dashboard, are illustrations, not promises. We do not guarantee any income. Results depend on your audience, content, effort and advertiser approval, and most partners earn less than the examples shown.</p>
          <p><b>Not financial advice.</b> Offers are provided by third-party financial companies. Terms, eligibility and rates are set by them and can change. Partners must disclose their commission in every post, as FTC rules require.</p>
          <p>© {new Date().getFullYear()} {brandName}. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
