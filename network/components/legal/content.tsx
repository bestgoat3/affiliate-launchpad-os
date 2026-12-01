import type { ReactNode } from 'react';

/*
 * Noblevant legal set. Written in plain English to match how the platform actually works.
 * NOTE FOR THE OWNER: this is a strong, practical starting point, not legal advice.
 * Have a licensed attorney review it (especially governing law, liability caps, and state
 * privacy requirements) before relying on it. Never put the owner's personal name here:
 * the operator is always the `legal_entity` setting.
 */

// Must match the version stored with each partner's e-signature in onboarding (app/app/onboarding/actions.ts).
export const PARTNER_AGREEMENT_VERSION = '2026-12';
export const LAST_UPDATED = 'December 1, 2026';

export interface LegalCtx { brand: string; entity: string; address: string; email: string; domain: string }
export interface LegalSection { id: string; title: string; body: ReactNode }
export interface LegalDoc {
  title: string; summary?: string; updated: string; version?: string; keyPoints?: ReactNode[];
  sections: LegalSection[]; contactEmail: string;
}

export const LEGAL_PAGES: { slug: string; title: string; short: string; description: string }[] = [
  { slug: 'terms', title: 'Terms of Use', short: 'Terms', description: 'The rules for using this website.' },
  { slug: 'privacy', title: 'Privacy Policy', short: 'Privacy', description: 'What we collect, why, and your choices.' },
  { slug: 'partner-terms', title: 'Partner Agreement', short: 'Partner Agreement', description: 'The agreement every approved creator signs.' },
  { slug: 'disclosures', title: 'Advertiser & Affiliate Disclosure', short: 'Disclosures', description: 'How we and our partners are paid.' },
  { slug: 'earnings', title: 'Earnings Disclaimer', short: 'Earnings', description: 'Why examples are not promises.' },
  { slug: 'ftc-guide', title: 'FTC Disclosure Guide for Creators', short: 'FTC Guide', description: 'How to disclose correctly on every platform.' },
  { slug: 'cookies', title: 'Cookie Notice', short: 'Cookies', description: 'The few cookies we use and why.' },
];

const Contact = ({ c }: { c: LegalCtx }) => (
  <p>{c.entity}{c.address ? `, ${c.address}` : ''}. Email: <a href={`mailto:${c.email}`}>{c.email}</a>. We aim to reply within 5 business days.</p>
);

const Do = ({ children }: { children: ReactNode }) => (
  <li className="list-none"><span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-aqua text-[11px] font-bold text-ink" aria-label="Do">✓</span>{children}</li>
);
const Dont = ({ children }: { children: ReactNode }) => (
  <li className="list-none"><span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#fde2df] text-[11px] font-bold text-ink" aria-label="Don't">✕</span>{children}</li>
);
const Example = ({ children }: { children: ReactNode }) => (
  <blockquote className="mt-3 rounded-xl border-l-2 border-uv bg-pearl/80 px-4 py-3 font-medium text-fg">{children}</blockquote>
);

function terms(c: LegalCtx): LegalDoc {
  return {
    title: 'Terms of Use', updated: LAST_UPDATED, contactEmail: c.email,
    summary: `These terms cover your use of ${c.domain}. If you become an approved creator partner, the Partner Agreement also applies.`,
    keyPoints: [
      'Use the site lawfully and do not try to break into accounts or systems.',
      'Applying does not guarantee approval.',
      'Offers come from third-party financial companies that make their own decisions.',
      'Nothing here is financial, legal, or tax advice.',
    ],
    sections: [
      { id: 'who-we-are', title: 'Who we are', body: <p>{c.brand} is a creator partner network operated by {c.entity} (&quot;{c.brand}&quot;, &quot;we&quot;, &quot;us&quot;). These Terms of Use (&quot;Terms&quot;) govern your access to and use of {c.domain} and its subdomains, including our tracking links (the &quot;Site&quot;). By using the Site you agree to these Terms. If you do not agree, please do not use the Site.</p> },
      { id: 'eligibility', title: 'Eligibility', body: <p>You must be at least 18 years old and able to form a binding contract to apply or create an account. Accounts are personal and may not be shared or transferred.</p> },
      { id: 'accounts', title: 'Accounts and security', body: <ul>
        <li>Partner accounts are created by invitation only, after approval.</li>
        <li>You are responsible for keeping your login details secure and for activity under your account. Tell us right away at <a href={`mailto:${c.email}`}>{c.email}</a> if you suspect unauthorized access.</li>
        <li>We may require additional verification, including two-step verification, to protect accounts.</li>
      </ul> },
      { id: 'acceptable-use', title: 'Acceptable use', body: <><p>You agree not to:</p><ul>
        <li>access data, accounts, or areas of the Site you are not authorized to access;</li>
        <li>probe, scan, or test the Site&apos;s security, or interfere with its operation;</li>
        <li>send automated, fake, or fraudulent traffic, including through our tracking links;</li>
        <li>scrape, copy, or resell the Site&apos;s content or data;</li>
        <li>misrepresent your identity or your connection to {c.brand}.</li>
      </ul></> },
      { id: 'applications', title: 'Applications', body: <p>Submitting an application, booking a call, or receiving an invitation does not guarantee acceptance into the partner program. We review every application and may approve, waitlist, or decline it at our discretion. We do not have to give a reason.</p> },
      { id: 'third-party', title: 'Third-party offers and links', body: <p>The Site features products and services from third-party companies such as banks, lenders, and business service providers (&quot;Advertisers&quot;). Advertisers set their own terms, eligibility, rates, and fees, and make their own approval decisions. We do not control and are not responsible for their products, websites, or decisions. Read each Advertiser&apos;s terms before applying.</p> },
      { id: 'no-advice', title: 'No financial advice', body: <p>Content on the Site is for general information only. It is not financial, investment, legal, credit, or tax advice. Consider speaking with a qualified professional before making financial decisions.</p> },
      { id: 'ip', title: 'Our content and brand', body: <p>The Site, including its design, text, graphics, logos, and software, is owned by {c.entity} or its licensors and is protected by intellectual property laws. You may not use our name or logo without written permission, except as the Partner Agreement allows. Advertiser names and logos belong to their owners and are shown to identify their offers.</p> },
      { id: 'disclaimers', title: 'Disclaimers', body: <p>The Site is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent permitted by law, we disclaim all warranties, express or implied, including merchantability, fitness for a particular purpose, and non-infringement. We do not promise that the Site will be uninterrupted, error-free, or that any figures shown are accurate for your situation.</p> },
      { id: 'liability', title: 'Limitation of liability', body: <p>To the fullest extent permitted by law, {c.entity} will not be liable for any indirect, incidental, special, consequential, or punitive damages, or for lost profits, data, or goodwill, arising from your use of the Site. Our total liability for any claim related to the Site is limited to one hundred US dollars (US$100). Some jurisdictions do not allow these limits, so they may not fully apply to you.</p> },
      { id: 'indemnity', title: 'Indemnity', body: <p>You agree to defend and indemnify {c.entity} against claims, losses, and costs (including reasonable legal fees) arising from your misuse of the Site or your violation of these Terms.</p> },
      { id: 'law', title: 'Governing law and disputes', body: <p>These Terms are governed by the laws of the State of [STATE], United States, without regard to conflict-of-law rules. Any dispute will be resolved in the state or federal courts located in [COUNTY, STATE], and you consent to their jurisdiction. Before filing a claim, you agree to contact us first so we can try to resolve it informally within 30 days.</p> },
      { id: 'changes', title: 'Changes to these Terms', body: <p>We may update these Terms from time to time. We will change the &quot;Last updated&quot; date above and, for material changes, notify partners by email or in the dashboard. Continued use after changes take effect means you accept them.</p> },
      { id: 'contact', title: 'Contact', body: <Contact c={c} /> },
    ],
  };
}

function privacy(c: LegalCtx): LegalDoc {
  return {
    title: 'Privacy Policy', updated: LAST_UPDATED, contactEmail: c.email,
    summary: `This policy explains what personal information ${c.entity} collects through ${c.brand}, how we use it, who we share it with, and the choices you have.`,
    keyPoints: [
      'We collect what we need to review applications, run the partner program, and attribute clicks and conversions.',
      'IP addresses from link clicks are one-way hashed. We do not store the raw IP.',
      'We never store bank, card, or tax ID numbers. Those go directly to our payments provider.',
      'We do not sell or share personal information for cross-context behavioral advertising.',
    ],
    sections: [
      { id: 'scope', title: 'Who this covers', body: <p>This policy covers three groups: <b>visitors</b> to {c.domain}, <b>applicants and partners</b> (creators who apply to or join the program), and <b>people who click a partner&apos;s tracked link</b>. {c.entity} is the business responsible for this information.</p> },
      { id: 'collect', title: 'Information we collect', body: <>
        <p><b>Applicants and partners</b></p>
        <ul>
          <li>Contact details: name, email, phone number, country and state.</li>
          <li>Application and onboarding answers: social profiles and handles, follower and view counts, niche and audience, content style, experience, goals, and anything you choose to write.</li>
          <li>Profile photo you upload, or a public profile image fetched from your social handle if you don&apos;t upload one.</li>
          <li>Call booking details: the time you pick and any note you add.</li>
          <li>Agreement records: your typed signature, the time, the agreement version, and a one-way hash of your IP address.</li>
          <li>Compliance check answers and score.</li>
          <li>Payout and tax status (for example &quot;completed&quot;). Payment and tax details themselves are entered only with our payments provider.</li>
          <li>Account and security data: login email, hashed password, session records, and two-step verification settings.</li>
        </ul>
        <p><b>People who click partner links and visit creator pages</b></p>
        <ul>
          <li>A random click ID and the time of the click.</li>
          <li>A one-way hash of the IP address, so we can detect duplicate and fraudulent clicks without keeping the IP itself.</li>
          <li>Device type, operating system, and browser, read from the user agent.</li>
          <li>Approximate country and region, provided by our hosting network.</li>
          <li>The referring website and the traffic source (for example Instagram, TikTok, YouTube, or email) and any UTM tags in the link.</li>
        </ul>
        <p><b>Everyone</b>: basic server logs (time, page, response) kept by our hosting provider for security and reliability.</p>
      </> },
      { id: 'use', title: 'How we use information', body: <ul>
        <li>Review applications, schedule calls, and decide on approval.</li>
        <li>Create and secure partner accounts, including invitations and two-step verification.</li>
        <li>Attribute clicks and conversions to the right partner and link, calculate commissions, and pay partners.</li>
        <li>Detect and prevent fraud, bots, and program-rule violations.</li>
        <li>Show partners reporting about their own links, and show the public a partner&apos;s creator page.</li>
        <li>Send service emails: application updates, invitations, booking confirmations and calendar invites, reminders, conversion notices, and statements.</li>
        <li>Comply with law, taxes, and accounting, and resolve disputes.</li>
      </ul> },
      { id: 'share', title: 'How we share information', body: <><ul>
        <li><b>Affiliate networks and advertisers:</b> we pass a random click ID, the partner&apos;s identifier, and a link label with each click so conversions can be attributed. We do not send applicants&apos; or visitors&apos; names or contact details.</li>
        <li><b>Service providers</b> that process data for us under contract: hosting and database (Railway), email delivery (Resend), domain and DNS (Namecheap), and our payments provider for payouts and tax forms.</li>
        <li><b>Legal and safety:</b> when required by law, or to protect rights, safety, and the integrity of the program.</li>
        <li><b>Business transfers:</b> if the business is sold or reorganized, information may transfer to the new owner under this policy.</li>
      </ul><p>We do not sell personal information, and we do not share it for cross-context behavioral advertising.</p></> },
      { id: 'cookies', title: 'Cookies', body: <p>We use a small number of necessary cookies, such as the secure session cookie that keeps you logged in. Tracking links do not set advertising cookies. See our <a href="/legal/cookies">Cookie Notice</a>.</p> },
      { id: 'retention', title: 'How long we keep information', body: <ul>
        <li>Declined or inactive applications: up to 24 months, then deleted or anonymized.</li>
        <li>Partner account and commission records: for the life of the account plus up to 7 years, for tax, accounting, and dispute purposes.</li>
        <li>Click records: up to 25 months, then aggregated or deleted.</li>
        <li>Session records expire automatically; email logs are kept up to 24 months.</li>
      </ul> },
      { id: 'security', title: 'Security', body: <p>We use encryption in transit (HTTPS), hashed passwords and IP addresses, database-level access controls that keep each partner&apos;s data separate, two-step verification for administrators, and least-privilege access. No system is perfectly secure, so please use a strong, unique password.</p> },
      { id: 'rights', title: 'Your rights and choices', body: <>
        <p>Depending on where you live, you may have the right to:</p>
        <ul>
          <li>know what personal information we hold about you and get a copy;</li>
          <li>correct inaccurate information;</li>
          <li>delete your information, subject to records we must keep by law;</li>
          <li>opt out of the sale or sharing of personal information (we do neither);</li>
          <li>limit the use of sensitive personal information (we do not use it to infer characteristics);</li>
          <li>not be discriminated against for using these rights.</li>
        </ul>
        <p><b>California residents (CCPA/CPRA):</b> in the last 12 months we collected identifiers, internet activity, approximate geolocation, professional information (your creator profile), and inferences limited to fraud and quality scoring, for the purposes listed above. To make a request, email <a href={`mailto:${c.email}`}>{c.email}</a>. We will verify your request by confirming the email on file. You may use an authorized agent.</p>
        <p>You can unsubscribe from non-essential emails at any time. Service emails about your account or payouts may still be sent.</p>
      </> },
      { id: 'children', title: "Children's privacy", body: <p>The Site is not intended for anyone under 18, and we do not knowingly collect information from children. If you believe a child has given us information, contact us and we will delete it.</p> },
      { id: 'international', title: 'International visitors', body: <p>We are based in, and store data in, the United States. If you use the Site from elsewhere, your information will be processed in the United States.</p> },
      { id: 'changes', title: 'Changes to this policy', body: <p>We will update the &quot;Last updated&quot; date when this policy changes, and notify partners of material changes by email or in the dashboard.</p> },
      { id: 'contact', title: 'Contact', body: <Contact c={c} /> },
    ],
  };
}

function partnerTerms(c: LegalCtx): LegalDoc {
  return {
    title: 'Partner Agreement', updated: LAST_UPDATED, contactEmail: c.email,
    version: `Version ${PARTNER_AGREEMENT_VERSION} (effective December 1, 2026)`,
    summary: `This agreement is between you and ${c.entity}, which operates ${c.brand}. You accept it when you e-sign it during onboarding. It explains how you earn, how you get paid, and the rules that keep the network trusted by advertisers.`,
    keyPoints: [
      'Use only your assigned links, and disclose your commission in every post.',
      'You earn the payout shown in your dashboard for each conversion the advertiser approves.',
      'Payouts are monthly, after the advertiser approves and pays. Reversed conversions are clawed back.',
      'No fake, incentivized, or misleading traffic, and never promise approval, rates, or income.',
    ],
    sections: [
      { id: 'definitions', title: 'Definitions', body: <ul>
        <li><b>&quot;Advertiser&quot;</b>: a company whose product or service is offered through the program, directly or through an affiliate network.</li>
        <li><b>&quot;Offer&quot;</b>: a specific product and qualifying action (for example, an approved account or a completed registration).</li>
        <li><b>&quot;Conversion&quot;</b>: a qualifying action completed by someone who used your tracked link, as reported by the Advertiser or network.</li>
        <li><b>&quot;Dashboard&quot;</b>: your partner account at {c.domain}.</li>
      </ul> },
      { id: 'relationship', title: 'Approval and relationship', body: <><p>Participation is by approval only. You are an independent contractor, not an employee, agent, or partner in a legal sense. You may not make commitments on behalf of {c.brand} or any Advertiser.</p><p>We may change which Offers are available to you at any time. Offers can be paused or ended by Advertisers without notice.</p></> },
      { id: 'links', title: 'Tracked links and attribution', body: <ul>
        <li>Use only the tracked links, sub-links, short links, QR codes, and creator page we issue to you. Do not alter, cloak, or redirect them in ways that hide the destination.</li>
        <li>Conversions are attributed by our tracking together with the Advertiser&apos;s or network&apos;s reporting. If they disagree, the Advertiser&apos;s approved data controls.</li>
        <li>We are not responsible for conversions that cannot be tracked (for example, blocked by browser settings, ad blockers, or a visitor switching devices).</li>
      </ul> },
      { id: 'commissions', title: 'Commissions', body: <ul>
        <li>For each approved Conversion you earn the payout shown for that Offer in your Dashboard at the time of the click. Amounts shown to you are already your share, after our platform fee.</li>
        <li>Some Offers pay a revenue share or tiered amounts. Estimates in the Dashboard are estimates; the approved amount controls.</li>
        <li>Conversions show as <b>pending</b> until the Advertiser approves them, then <b>approved</b>, then <b>paid</b>.</li>
        <li>Revenue normally posts to your Dashboard the day after the activity, once it matches the network&apos;s daily report.</li>
        <li>We may change an Offer&apos;s payout going forward. Changes never reduce amounts already approved.</li>
      </ul> },
      { id: 'payouts', title: 'Payouts', body: <ul>
        <li>Approved commissions are paid monthly, after the Advertiser or network approves them and we receive payment. Network payment terms typically mean commissions are paid 30 to 60 days after the month they were earned.</li>
        <li>Payouts are made through our payments provider. You must complete payout and tax setup (for example a W-9 or W-8BEN) before payment.</li>
        <li>We may hold payment for activity under review for fraud or compliance until the review is complete.</li>
        <li>You are responsible for your own taxes. We may issue tax forms (such as a 1099) as required by law.</li>
      </ul> },
      { id: 'reversals', title: 'Reversals and clawbacks', body: <><p>Advertisers may reverse Conversions, for example for fraud, duplicates, cancellations, chargebacks, or failure to qualify. If a reversed Conversion was not yet paid, it is removed. If it was already paid, the amount is deducted from your future payouts. If your account closes with a negative balance caused by reversals, you agree to repay it within 30 days of our request.</p><p>We will show the status of every Conversion in your Dashboard. If you believe a reversal is wrong, contact us within 60 days and we will raise it with the Advertiser.</p></> },
      { id: 'disclosure', title: 'Required disclosure (FTC)', body: <><p>You must clearly and conspicuously disclose your financial relationship in every post, video, story, live stream, email, or page that includes or promotes your link. The disclosure must be:</p><ul>
        <li><b>visible without clicking &quot;more&quot;</b>, before or next to the link or recommendation;</li>
        <li><b>in plain words</b> your audience understands, in the same language as the content;</li>
        <li><b>said out loud</b> in video and live content, not only written in the caption.</li>
      </ul>
      <Example>&quot;Ad: I earn a commission if you sign up through my link.&quot;</Example>
      <Example>&quot;Paid partnership: this link pays me if you open an account.&quot;</Example>
      <p>Use the platform&apos;s built-in paid-partnership label where available, in addition to your own words. See the <a href="/legal/ftc-guide">FTC Disclosure Guide</a> for examples by platform.</p></> },
      { id: 'financial-rules', title: 'Rules for financial offers', body: <><p>Financial products are regulated. You must not:</p><ul>
        <li>promise or imply guaranteed approval, guaranteed rates, specific credit-score changes, debt elimination, or guaranteed income;</li>
        <li>state rates, fees, bonuses, or terms that the Advertiser has not published, or that are out of date;</li>
        <li>describe any product as &quot;free money&quot;, &quot;risk-free&quot;, or &quot;no catch&quot;;</li>
        <li>give personalized financial, legal, or tax advice, or present yourself as a licensed professional unless you are one;</li>
        <li>target people under 18, or use content that is deceptive, discriminatory, or predatory.</li>
      </ul><p>Always tell your audience to read the provider&apos;s terms and that approval depends on the provider.</p></> },
      { id: 'prohibited', title: 'Prohibited traffic and practices', body: <ul>
        <li>Fake, bot, automated, or purchased clicks, and clicking your own links to inflate numbers.</li>
        <li>Incentivized traffic: paying, gifting, or rewarding people to click, sign up, or apply, unless an Offer explicitly allows it in writing.</li>
        <li>Bidding on Advertiser brand names or misspellings in search or social ads, or using them in domains or handles.</li>
        <li>Spam, including unsolicited email, text messages, or direct messages, and anything that violates CAN-SPAM or TCPA.</li>
        <li>Misleading claims, fake reviews or testimonials, fake screenshots of earnings or approvals, or impersonating an Advertiser or {c.brand}.</li>
        <li>Any traffic source that an Offer lists as not allowed.</li>
      </ul> },
      { id: 'quality', title: 'Quality reviews and enforcement', body: <p>We monitor traffic quality. If we detect fraud flags or compliance issues, we may pause your links while we review, withhold or reverse affected commissions, and remove you from the program. We will tell you why your account was paused.</p> },
      { id: 'content', title: 'Your content and our brand', body: <ul>
        <li>You own your content and are responsible for it, including compliance with laws and platform rules.</li>
        <li>You grant us a non-exclusive, royalty-free license to display your name, handles, and profile image on your creator page and inside the program.</li>
        <li>You may refer to {c.brand} only as the network you partner with. Do not imply that {c.brand} or any Advertiser endorses you personally. Advertiser trademarks may be used only as the Advertiser allows.</li>
      </ul> },
      { id: 'confidentiality', title: 'Confidentiality and data', body: <p>Payout rates, Advertiser terms, and Dashboard data are confidential and for your use only. Do not share them publicly or with competitors. Do not attempt to access other partners&apos; data. Each party will handle personal information it receives in line with applicable privacy law and our <a href="/legal/privacy">Privacy Policy</a>.</p> },
      { id: 'term', title: 'Term and termination', body: <p>This agreement starts when you e-sign it and continues until either side ends it. You may end it at any time by emailing us. We may end it at any time, with immediate effect for violations. On termination your links stop sending traffic to Offers. Approved commissions earned through compliant traffic before termination remain payable, subject to reversals.</p> },
      { id: 'warranties', title: 'Warranties and indemnity', body: <p>You confirm that you are at least 18, that the information you gave us is accurate, and that your content and traffic comply with this agreement and the law. You agree to defend and indemnify {c.entity} and Advertisers against claims, fines, and costs caused by your content, your traffic, or your breach of this agreement.</p> },
      { id: 'liability', title: 'Limitation of liability', body: <p>To the fullest extent permitted by law, neither party is liable for indirect, incidental, special, or consequential damages, or lost profits. Our total liability under this agreement is limited to the commissions owed to you for the three months before the claim. The program and Dashboard are provided &quot;as is&quot;.</p> },
      { id: 'law', title: 'Governing law', body: <p>This agreement is governed by the laws of the State of [STATE], United States. Disputes will be resolved in the courts of [COUNTY, STATE]. We may update this agreement by giving you at least 14 days&apos; notice in the Dashboard or by email; continuing to promote Offers after the effective date means you accept the update.</p> },
      { id: 'general', title: 'General', body: <p>This agreement, together with the Offer rules shown in your Dashboard, is the entire agreement between us about the program. If any part is unenforceable, the rest stays in effect. You may not assign this agreement without our consent. Notices to us go to <a href={`mailto:${c.email}`}>{c.email}</a>; notices to you go to your account email.</p> },
      { id: 'contact', title: 'Contact', body: <Contact c={c} /> },
    ],
  };
}

function disclosures(c: LegalCtx): LegalDoc {
  return {
    title: 'Advertiser & Affiliate Disclosure', updated: LAST_UPDATED, contactEmail: c.email,
    summary: `${c.brand} is free for readers and creators to use because advertisers pay us. Here is exactly how that works.`,
    sections: [
      { id: 'advertiser', title: 'Advertiser disclosure', body: <p>{c.brand} is operated by {c.entity}. We run a network of independent creators (&quot;partners&quot;) who promote financial products from third-party companies. We are compensated by those companies, directly or through affiliate networks, when people apply for or sign up for an offer through a partner&apos;s link. This compensation can affect which offers we feature and where they appear. We do not include every company or every financial product available.</p> },
      { id: 'affiliate', title: 'Affiliate disclosure', body: <p>Partners earn a commission when someone they refer completes a qualifying action, such as opening an account or registering a business. Partners must disclose this relationship clearly in every piece of content that contains their link, for example: &quot;I may earn a commission if you sign up through my link.&quot; Using a partner&apos;s link never costs you more.</p> },
      { id: 'editorial', title: 'How offers are chosen', body: <p>We select offers based on advertiser availability, approval rates, payout, and fit with partners&apos; audiences. Logos and brand names identify the companies behind each offer and belong to their owners. Their appearance does not mean those companies endorse {c.brand} or any partner.</p> },
      { id: 'earnings', title: 'Earnings disclaimer', body: <p>Earnings figures on this site, including the simulator, examples, and payout ranges, are illustrations, not promises. Results vary widely. See the full <a href="/legal/earnings">Earnings Disclaimer</a>.</p> },
      { id: 'not-advice', title: 'Not financial advice', body: <p>Nothing on this site is financial, investment, legal, credit, or tax advice. Providers set their own terms, eligibility, rates, and fees, and make their own approval decisions. Always read the provider&apos;s terms before applying.</p> },
      { id: 'contact', title: 'Contact', body: <Contact c={c} /> },
    ],
  };
}

function earnings(c: LegalCtx): LegalDoc {
  return {
    title: 'Earnings Disclaimer', updated: LAST_UPDATED, contactEmail: c.email,
    summary: 'We want you to make an informed decision. These are the facts about earnings in any creator partner program.',
    keyPoints: [
      'We do not guarantee any income.',
      'Examples, simulators, and estimates are illustrations based on assumptions you can see.',
      'Many partners earn little or nothing, especially at first.',
    ],
    sections: [
      { id: 'no-guarantee', title: 'No guarantee of earnings', body: <p>{c.entity} makes no promise or guarantee that you will earn any money by joining {c.brand}. Any reference to earnings, payouts, conversion rates, or results is not a statement that you will achieve the same or similar results.</p> },
      { id: 'illustrations', title: 'Simulators, examples, and estimates', body: <p>The earnings simulator, scenario examples, example dashboard, and estimated payout ranges are hypothetical. They use assumptions (such as clicks, conversion rates, and offer mix) that may not match your audience. Payout ranges shown inside the Dashboard are estimates; the amount the advertiser approves controls.</p> },
      { id: 'factors', title: 'What affects results', body: <ul>
        <li>The size, trust, and fit of your audience with each offer.</li>
        <li>How often and how well you create content, and the platforms you use.</li>
        <li>Advertiser approval decisions, eligibility rules, reversals, and payout changes.</li>
        <li>Offer availability, which can change at any time.</li>
      </ul> },
      { id: 'typical', title: 'Typical results', body: <p>Most creators in affiliate programs earn modest amounts, and many earn nothing. Earning meaningful income usually takes consistent effort over months. Past results of any partner, including figures shown as examples, do not predict your results.</p> },
      { id: 'contact', title: 'Contact', body: <Contact c={c} /> },
    ],
  };
}

function ftcGuide(c: LegalCtx): LegalDoc {
  return {
    title: 'FTC Disclosure Guide for Creators', updated: LAST_UPDATED, contactEmail: c.email,
    summary: 'The rule is simple: if you can earn money from a link, tell your audience clearly, every time, before they click. Here is how to do it on each platform.',
    keyPoints: [
      'Disclose in every piece of content with your link, not once in your bio.',
      'Put it where people will see it without tapping "more".',
      'In video and live content, say it out loud as well as writing it.',
      'Never promise approval, rates, or income.',
    ],
    sections: [
      { id: 'basics', title: 'The basics', body: <><p>The Federal Trade Commission requires creators to disclose any &quot;material connection&quot; with a brand, including earning a commission. Good disclosures are <b>clear</b> (plain words), <b>conspicuous</b> (hard to miss), and <b>close</b> to the recommendation or link.</p>
        <p>Good wording:</p>
        <Example>&quot;Ad: I earn a commission if you sign up through my link.&quot;</Example>
        <Example>&quot;Paid partnership with {c.brand}. I get paid if you open an account.&quot;</Example>
        <p>Not enough on its own: &quot;#sp&quot;, &quot;#collab&quot;, &quot;#partner&quot;, &quot;thanks to the brand&quot;, a disclosure hidden in a block of hashtags, or only in your bio.</p></> },
      { id: 'tiktok', title: 'TikTok', body: <ul>
        <Do>Turn on the <b>Content Disclosure / Branded content</b> toggle when posting.</Do>
        <Do>Say it in the first seconds: &quot;Quick heads up, this is an ad and I earn a commission if you use my link.&quot;</Do>
        <Do>Put &quot;Ad&quot; or &quot;Commission link&quot; at the start of the caption.</Do>
        <Dont>Rely on #ad buried after ten other hashtags.</Dont>
        <Dont>Say &quot;guaranteed approval&quot; or &quot;free money&quot;.</Dont>
      </ul> },
      { id: 'instagram', title: 'Instagram', body: <ul>
        <Do>Use the <b>Paid partnership</b> label on posts, Reels, and Stories where available.</Do>
        <Do>On Stories with a link sticker, add text on the same frame: &quot;Ad · I earn from this link&quot;.</Do>
        <Do>In Reels, say the disclosure out loud and put &quot;Ad:&quot; at the start of the caption.</Do>
        <Dont>Put the disclosure only in your bio or link-in-bio page.</Dont>
        <Dont>Use tiny, low-contrast text that blends into the background.</Dont>
      </ul> },
      { id: 'youtube', title: 'YouTube', body: <ul>
        <Do>Check <b>&quot;Includes paid promotion&quot;</b> in the video settings.</Do>
        <Do>Say it before you talk about the offer: &quot;This section is sponsored. If you sign up with my link, I earn a commission.&quot;</Do>
        <Do>Put the disclosure in the first lines of the description, above the link.</Do>
        <Dont>Mention it only at the end of the video or below the &quot;show more&quot; cut.</Dont>
      </ul> },
      { id: 'live', title: 'Live streams', body: <ul>
        <Do>Say the disclosure each time you mention or pin the link, not just once at the start.</Do>
        <Do>Pin a comment: &quot;Ad: commission link&quot;.</Do>
        <Dont>Pressure viewers with fake deadlines or claims about approval.</Dont>
      </ul> },
      { id: 'email', title: 'Email and newsletters', body: <ul>
        <Do>Put &quot;Ad&quot; or &quot;Sponsored&quot; in the subject line or the first line of the email.</Do>
        <Do>Add a clear note next to the link: &quot;I earn a commission if you sign up through this link.&quot;</Do>
        <Do>Only email people who opted in, and include an unsubscribe link (CAN-SPAM).</Do>
        <Dont>Send cold or purchased email lists.</Dont>
      </ul> },
      { id: 'link-in-bio', title: 'Link-in-bio and creator pages', body: <p>Your {c.brand} creator page shows a disclosure automatically. If you also use another link-in-bio tool, add a line at the top: &quot;Some links pay me a commission.&quot; You still need a disclosure in each post that points people to the link.</p> },
      { id: 'claims', title: 'What you can and cannot say', body: <ul>
        <Do>Share your honest experience and what the product is for.</Do>
        <Do>Use the hooks and key points provided in your Dashboard for each offer.</Do>
        <Do>Remind people to read the provider&apos;s terms and that approval is up to the provider.</Do>
        <Dont>Promise approval, specific rates, credit-score changes, or income.</Dont>
        <Dont>Show fake or edited screenshots of approvals or earnings.</Dont>
        <Dont>Pay or reward people to sign up.</Dont>
      </ul> },
      { id: 'help', title: 'Need a check?', body: <p>Not sure your post is compliant? Email it to <a href={`mailto:${c.email}`}>{c.email}</a> before posting and we will review it. Repeated missing disclosures can lead to your links being paused under the <a href="/legal/partner-terms">Partner Agreement</a>.</p> },
    ],
  };
}

function cookies(c: LegalCtx): LegalDoc {
  return {
    title: 'Cookie Notice', updated: LAST_UPDATED, contactEmail: c.email,
    summary: 'We keep cookies to the minimum needed to run the site securely.',
    sections: [
      { id: 'what', title: 'What cookies are', body: <p>Cookies are small text files a website stores in your browser. Similar technologies include local storage.</p> },
      { id: 'we-use', title: 'Cookies we use', body: <ul>
        <li><b>Session cookie (strictly necessary):</b> keeps you logged in to your partner or admin account. It is secure, HTTP-only, and expires after 30 days or when you log out.</li>
        <li><b>Security and sign-in state (strictly necessary):</b> short-lived values used during sign-in with Google to prevent forgery.</li>
        <li><b>Preferences (functional):</b> small settings stored in your browser, such as an application you have not finished, so you can pick up where you left off.</li>
      </ul> },
      { id: 'we-dont', title: 'What we do not use', body: <p>We do not use advertising or cross-site tracking cookies, and tracking links do not set cookies on our domain. Click attribution uses a random click ID passed in the link, not a cookie. Advertisers&apos; own websites may set their own cookies under their own policies once you arrive there.</p> },
      { id: 'control', title: 'Your choices', body: <p>You can block or delete cookies in your browser settings. If you block the session cookie, you will not be able to log in.</p> },
      { id: 'contact', title: 'Contact', body: <Contact c={c} /> },
    ],
  };
}

const BUILDERS: Record<string, (c: LegalCtx) => LegalDoc> = {
  terms, privacy, 'partner-terms': partnerTerms, disclosures, earnings, 'ftc-guide': ftcGuide, cookies,
};

export function getLegalDoc(page: string, c: LegalCtx): LegalDoc | null {
  const b = BUILDERS[page];
  return b ? b(c) : null;
}
