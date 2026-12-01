import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Aurora, Logo } from '@/components/ui';
import { LegalFooter } from '@/components/LegalFooter';
import { brand, getSetting } from '@/lib/settings';

export const dynamic = 'force-dynamic';
const TITLES: Record<string, string> = { terms: 'Terms of Use', privacy: 'Privacy Policy', 'partner-terms': 'Partner Terms', disclosures: 'Disclosures' };
export async function generateMetadata({ params }: { params: Promise<{ page: string }> }) { const { page } = await params; return { title: TITLES[page] ?? 'Legal' }; }

export default async function Legal({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  if (!TITLES[page]) notFound();
  const b = await brand();
  const entity = (await getSetting<string>('legal_entity')) || `${b.name} Partners`;
  const address = await getSetting<string>('legal_address');
  const cut = (await getSetting<number>('default_cut_bps')) / 100;
  const contact = <>{entity}{address ? `, ${address}` : ''}. Email: <a className="text-uv underline" href={`mailto:${b.support_email}`}>{b.support_email}</a></>;
  const H = ({ id, children }: { id?: string; children: React.ReactNode }) => <h2 id={id} className="mt-10 text-xl font-semibold tracking-tight">{children}</h2>;
  return (
    <div>
      <Aurora dense />
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4"><Logo name={b.name} /><nav className="flex gap-3 text-sm text-muted">{Object.entries(TITLES).map(([k, v]) => <Link key={k} href={`/legal/${k}`} className={k === page ? 'text-fg' : 'hover:text-fg'}>{v}</Link>)}</nav></header>
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-6">
        <article className="card leading-relaxed [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
          <div className="label">Last updated December 1, 2026</div>
          <h1 className="mt-2 text-[30px] font-semibold tracking-tight">{TITLES[page]}</h1>
          {page === 'disclosures' && (<>
            <H>Advertiser disclosure</H>
            <p>{b.name} is operated by {entity}. We run a network of independent creators (&quot;partners&quot;) who promote financial products from third-party companies. We are compensated by those companies, through affiliate networks, when people apply or sign up through partner links. This compensation can affect which offers we feature and how they are presented. We do not include every company or every financial product available in the market.</p>
            <H>Affiliate disclosure</H>
            <p>Partners earn a commission when someone they refer completes a qualifying action. Partners are required to disclose this relationship clearly in every piece of content that contains their link, for example: &quot;I may earn a commission if you sign up through my link.&quot;</p>
            <H id="earnings">Earnings disclaimer</H>
            <p>Any earnings figures shown on this site, including in the earnings simulator, scenario examples, and example dashboards, are hypothetical illustrations. They are not a promise or guarantee of earnings. Results vary widely and depend on your audience, content, effort, offer availability, and whether advertisers approve conversions. Many partners earn little or nothing. Payout amounts shown to partners are their share after our {cut}% platform fee and can change if advertisers change their rates.</p>
            <H>Not financial advice</H>
            <p>Nothing on this site is financial, legal, tax, or investment advice. Offers are provided by third parties who set their own terms, eligibility, rates, and fees. Always read the provider&apos;s terms before applying.</p>
            <H>Contact</H><p>{contact}</p>
          </>)}
          {page === 'terms' && (<>
            <p>These terms govern your use of the {b.name} website operated by {entity} (&quot;we&quot;, &quot;us&quot;). By using the site you agree to them.</p>
            <H>Use of the site</H><ul><li>You may use the site for lawful purposes only.</li><li>Do not attempt to access accounts, data, or areas you are not authorized to access, or interfere with the site&apos;s operation.</li><li>Applying does not guarantee acceptance into the partner program.</li></ul>
            <H>Third-party offers and links</H><p>The site links to products and services offered by third parties. We do not control and are not responsible for their content, terms, or decisions, including approval of any application.</p>
            <H>No warranties</H><p>The site is provided &quot;as is&quot; without warranties of any kind. To the fullest extent allowed by law, we are not liable for indirect, incidental, or consequential damages arising from use of the site.</p>
            <H>Changes</H><p>We may update these terms. Continued use after changes means you accept them.</p>
            <H>Contact</H><p>{contact}</p>
          </>)}
          {page === 'privacy' && (<>
            <p>This policy explains what {entity} collects through {b.name} and how it is used.</p>
            <H>What we collect</H><ul>
              <li><b>Applicants:</b> name, email, phone, country/state, social profile handles and audience figures, and your answers to the application.</li>
              <li><b>Partners:</b> account email, display name, agreement signature record (name, time, and a one-way hashed IP address), payout and tax status flags. Bank, card, and tax ID numbers are entered only with our payments provider and are never stored by us.</li>
              <li><b>People who click partner links:</b> a random click ID, time, a one-way hash of the IP address (the raw IP is not stored), device type, operating system, browser, country/region, referring page, and UTM tags. We do not set advertising cookies on redirects.</li>
            </ul>
            <H>How we use it</H><ul><li>To review applications and run the partner program.</li><li>To attribute clicks and conversions to the right partner and pay commissions.</li><li>To prevent fraud and enforce program rules.</li><li>To send transactional emails (applications, invites, reminders, conversion notices, statements).</li></ul>
            <H>Sharing</H><p>We share click IDs and partner identifiers with affiliate networks to attribute conversions. We use service providers for hosting, email delivery, scheduling, and payments, under their own privacy terms. We do not sell personal information.</p>
            <H>Retention and your choices</H><p>We keep data as long as needed to run the program, meet legal and tax obligations, and resolve disputes. You can ask to access, correct, or delete your personal information by emailing us. Commission records may be kept as required by law.</p>
            <H>Contact</H><p>{contact}</p>
          </>)}
          {page === 'partner-terms' && (<>
            <p>These Partner Terms are an agreement between you and {entity}, which operates {b.name}. You accept them when you sign the Partner Agreement during onboarding.</p>
            <H>1. Eligibility and approval</H><p>Participation is by approval only. We may decline, pause, or end participation at our discretion, including for quality or compliance reasons.</p>
            <H>2. Links and attribution</H><p>Use only the tracked links issued to you. Commissions are attributed by our tracking and the advertiser&apos;s reporting. We are not responsible for conversions that cannot be tracked (for example, blocked by browser settings).</p>
            <H>3. Commissions</H><ul><li>You earn the net payout shown in your dashboard for each conversion the advertiser approves. Our platform fee ({cut}% unless agreed otherwise) is already deducted from the amounts you see.</li><li>Conversions are pending until the advertiser approves them. Advertisers may reverse conversions (for example for fraud, duplicates, or failed qualification); reversed amounts are deducted, including from future payouts if already paid.</li><li>Payouts are made after we receive payment from the network, through our payments provider. You are responsible for your own taxes.</li></ul>
            <H>4. Required disclosure (FTC)</H><p>You must clearly and conspicuously disclose your financial relationship in every post, video, story, live, or email that includes your link, before or next to the link, in words your audience will understand (for example, &quot;#ad&quot; or &quot;I earn a commission if you sign up through my link&quot;).</p>
            <H>5. Prohibited practices</H><ul><li>Fake, bot, automated, or incentivized traffic, including paying or rewarding people to sign up.</li><li>Misleading claims: guaranteed approval, guaranteed income, specific rates or results not stated by the advertiser, &quot;free money&quot;, or &quot;risk-free&quot;.</li><li>Bidding on advertiser brand names in search ads, spam, or impersonating the advertiser or {b.name}.</li><li>Any traffic source an offer lists as not allowed.</li></ul>
            <H>6. Content and brand use</H><p>You are responsible for your content and for complying with laws and platform rules. Do not imply that {b.name} or any advertiser endorses you beyond this program.</p>
            <H>7. Data</H><p>We provide reporting about your own links. Do not attempt to access other partners&apos; data.</p>
            <H>8. Termination</H><p>Either side may end participation at any time. Approved commissions earned through compliant traffic before termination remain payable, subject to reversals.</p>
            <H>9. Limitation of liability</H><p>To the fullest extent allowed by law, our total liability is limited to the commissions owed to you in the prior three months.</p>
            <H>Contact</H><p>{contact}</p>
          </>)}
        </article>
      </main>
      <LegalFooter brandName={b.name} />
    </div>
  );
}
