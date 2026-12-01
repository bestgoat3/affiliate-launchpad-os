# Reddit Problems for B2C SaaS: Housing, Homeownership, Life Admin, Consumer Disputes, Cars, Moving, Everyday Legal

Research date: 2026-12-01. Mainly US.

**IMPORTANT METHOD CAVEAT (read first):** Reddit itself could not be reached from this research environment. WebFetch refuses old.reddit.com; WebSearch with `allowed_domains: reddit.com` returns "domains are not accessible to our user agent"; direct curl to www.reddit.com and the Pullpush archive API was refused by the egress proxy (HTTP 403). As a result, this file contains **no verbatim Reddit quotes with thread URLs or upvote counts**. The Reddit signal included here is second-hand (news articles and blogs that summarize Reddit threads) and is flagged as such. Before any build decision, someone with a normal browser should pull 3-5 top threads per candidate from the subreddits listed in the brief and record quotes and engagement. Everything below is cited to sources that were actually retrieved.

## Key Question 1: Which recurring pain points are widespread, under-solved, and suitable for B2C subscription + B2B? (6-10 candidates)

### Takeaway
The strongest candidates combine (a) a large, measurable population, (b) a money-losing moment with a deadline, and (c) an incumbent that serves the *other side* of the transaction (landlord, insurer, warranty firm, mover) rather than the consumer. Best-scored: renter deposit protection, insurance non-renewal/premium-shock navigation, and home warranty/insurance claim documentation. Home maintenance/record apps and AI "call customer service for me" agents are real pains but are already crowded.

### Cited Findings

#### Candidate 1: Renter security-deposit protection (move-in/out evidence, state deadline tracking, dispute letter)
- Complaint pattern (second-hand, viral, not Reddit): a renter showed photos of a spotless empty apartment while the landlord's photos showed clutter; she got a $40.96 check instead of the $500 owed. — [AOL / In The Know](https://www.aol.com/entertainment/renter-catches-landlord-alleged-security-181940436.html)
- A 2026 deposit guide that cites a Reddit poster recommends timestamped photos and video of every room, emailed to yourself to create a dated record; landlord lacking move-in photos makes tenant's move-out photos decisive. — [The Complete Lawyer, 2026 guide](https://thecompletelawyer.com/security-deposit-back/)
- Wikipedia summary: studies show landlords often improperly withhold deposits and get away with it because fighting is too much trouble. — [Wikipedia: Security deposit](https://en.wikipedia.org/wiki/Security_deposit)
- Scale of withholding (all commercially sponsored / self-selected, treat as indicative): Porch survey says landlords hold back an average 36.1% of deposits — [Domino](https://www.domino.com/content/what-can-landlord-deduct-from-security-deposit/); Rent.com 2013 survey: 26% of renters denied deposits (OLD, 2013) — [Yahoo](https://www.yahoo.com/now/2013-01-29-security-deposit-refund.html); Tenants Together member survey: 36% had entire deposit withheld at last move — [Tenants Together](https://www.tenantstogether.org/node/9253); only 35% of renters got deposit back within one week — [Baselane compilation](https://www.baselane.com/resources/security-deposit-statistics)
- UK analog: tenants who dispute deductions get ~79% of their deposit back on average (suggests disputing pays). — [Generation Rent](https://www.generationrent.org/?p=10334)
- State rules vary (e.g., Seattle: landlord must use signed move-in checklist and return deposit/statement within 30 days; Michigan student guidance: no deduction for cleaning) — creates value in jurisdiction-aware deadline logic. — [Seattle.gov](https://www.seattle.gov/rentinginseattle/renters/moving-out/return-of-your-security-deposit); [UMich Student Legal Services](https://studentlegalservices.umich.edu/node/33)
- Incumbents are landlord/PM-side: zInspector/zTenant (tenant-completed move-in for PMs, claims 20,000+ reviews at 4.9) — [zInspector support](https://support.zinspector.com/article/13-4-tenant-completed-move-in/); RentCheck (guided resident self-inspection, PMS integrations) — [RentCheck](https://www.getrentcheck.com/); SnapInspect — [SnapInspect](https://www.snapinspect.com/)
- Renter-side tools are thin: Tenant Inspect ($19.99 one-time, ~11 ratings) — [App Store](https://apps.apple.com/us/app/tenant-inspect-rental-report/id6450515110); free open-source offline alternative (QuickCasa) sets a free baseline — [GitHub](https://github.com/QuickCasa/rental-inspection)
- Market: Q3 2026 homeownership 65.5% of ~134 million households (so roughly 46 million renter households, derived). — [NAHB Eye on Housing](https://eyeonhousing.org/2026/10/homeownership-rate-rises-to-65-5/)

#### Candidate 2: Homeowners insurance non-renewal / premium-shock navigator (shop, remediate, document, appeal)
- NAIC's first national homeowners baseline: company-initiated non-renewals per 1,000 policies rose 216% in the West and 96% in the Southeast, 2018-2024; inflation-adjusted premiums up 18% NE, 25% MW, 27% SE, 43% West. — [actuary.info summary of NAIC](https://actuary.info/insights/naic-2026-national-homeowners-mcas-nonrenewal-premium-analysis); Newsweek attributes the 216% to the Southeast instead — [Newsweek](https://www.newsweek.com/map-reveals-regions-insurers-dropping-homeowners-record-rates-12341750) (conflict; NAIC-sourced version says West)
- CNBC (Aug 2026): homeowners paying much more and "keeping coverage is getting harder," per NAIC report. — [CNBC](https://www.cnbc.com/2026/08/06/homeowners-insurance-costs-soar-naic-report.html)
- Insurance.com survey: 11% reported a home policy canceled, up from 7% in 2025. — [Insurance.com](https://insurance.com/home-and-renters-insurance/home-insurance-premium-trends)
- Insurify: 2026 national average ~$3,057, +~4% after +12% in 2025; some counties up to 33% in H1 2026. — [Insurify](https://insurify.com/homeowners-insurance/insights/rates-increase-first-half-2026/)
- Countertrend: S&P approved rate changes fell from ~13.6% (2024) to ~6.3% (2025) to ~1.8% through July 2026 (per search summary of coverage) — so the pain is shifting from "rate shock everywhere" to "non-renewal/inspection-driven drops in specific regions." — [Insurance.com](https://insurance.com/home-and-renters-insurance/home-insurance-premium-trends); [HousingWire](https://www.housingwire.com/articles/insurance-market-state-pressure-2026/)
- Many "what to do 60 days before renewal" guides exist, but they are content/lead-gen pages, not tools. — [SuperMoney](https://www.supermoney.com/insurers-are-dropping-homeowners); [SmartRatesUSA](https://smartratesusa.com/articles/home-insurance-non-renewal-2026-what-to-do)

#### Candidate 3: Home warranty and insurance claim documentation / denial fighter
- BBB complaint (May 2025): "After five years of monthly premium payments I was denied replacement of my ac unit." — [BBB AHS reviews](https://prod.bbb.org/us/tn/memphis/profile/home-warranty-plans/american-home-shield-0543-22001027/customer-reviews?page=26)
- AARP community: HVAC problem "after a month, has not been fixed." — [AARP Community](https://community.aarp.org/benefits-discounts-7/problems-with-american-home-shield-7558)
- Trustpilot reviewer: claim denied and "NO ONE would ever connect me with the person who declined the claim." — [Trustpilot AHS](https://www.trustpilot.com/review/ahs.com?page=2); but AHS Trustpilot overall ~4.0/5 across ~14,900 reviews (mixed, not uniformly negative)
- Local TV: "No Guarantee: Homeowners' reliance on home warranties may end in broken expectations" (Jul 2025). — [AZFamily](https://www.azfamily.com/2025/07/28/no-guarantee-homeowners-reliance-home-warranties-may-end-broken-expectations/?tbref=hp); NBC Palm Springs (Nov 2024, older): complaints pile up over denied claims — [NBC Palm Springs](https://nbcpalmsprings.com/2024/11/19/complaints-pile-up-against-american-home-shield-over-denied-claims)
- Business Consumer Alliance: 117 AHS complaints closed in 3 years; 29 refused adjustment on contract terms, 76 agreed adjustments — i.e., pushing back often works. — [BCA report](https://report.checkbca.org/report/american-home-shield-98000085/complaints)
- Law-firm content claims 80,000+ BBB complaints and class actions/AG scrutiny into 2026 — UNVERIFIED, interested source. — [Lawfold](https://lawfold.com/american-home-shield-lawsuit/)
- Common denial reason is "pre-existing condition"/lack of maintenance — which ties directly to having dated maintenance records (synergy with Candidate 4). — [AARP Community](https://community.aarp.org/benefits-discounts-7/problems-with-american-home-shield-7558)

#### Candidate 4: Home records / maintenance / warranty vault ("home binder")
- Centriq shut down January 31, 2026 and deleted user data (one source says early 2025 — conflict). Orphaned users = acquisition opportunity, but also a trust warning about data portability. — [RealEstateLedger](https://realestateledger.io/comparisons/homezada-vs-centriq); [DwellPulse](https://www.dwellpulse.com/blog/the-best-home-maintenance-apps-in-2026-an-honest-comparison/)
- HomeZada complaints: billing/support frustrations on G2, "comprehensive but overwhelming," mobile app historically ~2.9/5 (unverified), maintenance paywalled at ~$99+/yr. — [RealEstateLedger best homeowner apps](https://realestateledger.io/guides/best-homeowner-apps); [Onotto](https://www.onotto.com/best-home-maintenance-app/)
- Dwellin: free tier funnels to $99/yr rewards subscription; less document-backed record keeping. — [Upkeepify](https://upkeepify.com/blog/best-home-maintenance-apps-2026/)
- SATURATION: many small apps (Warranty Wallet, HomeOps, Homellow, HomeBeacon, Redi) and at least 6-7 vendors publishing "best home maintenance apps 2026" comparisons of their own products. — [Warranty Wallet](https://apps.apple.com/us/app/-/id6754895555); [HomeOps](https://apps.apple.com/us/app/homeops/id6757079569); [OneHaus](https://onehaus.app/blog/best-home-maintenance-apps-2026); [Homeplexi](https://www.homeplexi.com/blogs/best-home-maintenance-management-apps-2026)

#### Candidate 5: AI agent that calls customer service / fights for refunds ("customer service hell")
- Consumer-side voice agents already exist: Pine AI (founded June 2024; calls, cancels, finds bill fees) — [19pine.ai](https://www.19pine.ai/); refundme.ai (navigates IVR, waits on hold, 25% success fee, self-claimed 92% success) — [refundme.ai](https://www.refundme.ai/); Hold For Me (Bland API) — [Product Hunt](https://www.producthunt.com/products/hold-for-me); CallZero — [aiagentstore](https://aiagentstore.ai/ai-agent/callzero-ai)
- Trend coverage cites CNBC reporting that company chatbots steer people away from refunds "until they drop the complaint." — [The State of AI](https://www.thestateofai.com/news/ai-agents-calling-customer-service)
- Businesses are bracing for consumer AI agents at scale. — [Entrepreneur](https://www.entrepreneur.com/business-news/tech/your-customers-just-got-an-ai-agent-is-your-business-ready-to-talk-to-them)
- No independent data on success rates. — [The State of AI](https://www.thestateofai.com/news/ai-agents-calling-customer-service)

#### Candidate 6: Car repair quote second opinion / overcharge check
- r/MechanicAdvice thread (second-hand via AOL/inkl): a user asking if a long-time dealership was overcharging drew "hundreds" of distrust stories; commenters suggested transparent pricing tools and mechanic "report cards." — [AOL](https://www.aol.com/lifestyle/one-reddit-debate-exposed-little-231042443.html); [inkl](https://www.inkl.com/news/the-one-reddit-debate-that-exposed-how-little-men-trust-mechanics)
- Viral cases: $9,700 quote questioned — [Motor1](https://www.motor1.com/news/786053/woman-quoted-9700-repair/); $8,600 dealership quote cut by second opinion — [Motor1](https://www.motor1.com/news/792686/car-dealership-8600-dollar-quote-second-opinion/); Autopian reader thread "worst repair quote" — [The Autopian](https://www.theautopian.com/what-is-the-worst-repair-quote-youve-had-from-a-mechanic/)
- 2012 Northwestern study: technicians more likely to quote women higher prices (OLD). — via [AOL mechanic overcharging](https://www.aol.com/articles/m-mechanic-tell-mechanic-overcharging-141117772.html)
- Incumbents not verified in this pass (RepairPal estimates, JustAnswer paid Q&A, RepairSmith reviews exist on Trustpilot). — [Trustpilot RepairSmith](https://uk.trustpilot.com/review/repairsmith.com)

#### Candidate 7: Mover vetting and hostage-load protection
- FMCSA Operation Protect Your Move final report (Jan 2025): 62 investigations, 380 household-goods complaints, 128 hostage complaints (an April 2024 report lists 97/494/205 — figures conflict). — [FMCSA OPYM 2024 report](https://www.fmcsa.dot.gov/sites/fmcsa.dot.gov/files/2025-07/OPYM_report_2024.pdf); [FMCSA April 2024](https://www.fmcsa.dot.gov/sites/fmcsa.dot.gov/files/2024-04/OPYM_report_Final.pdf)
- AARP: hostage-load complaints rose from 364 (2017) to 495 (2019) to 932 by late July of a later year (OLDER data). — [AARP](https://www.aarp.org/money/scams-fraud/phony-movers/)
- One mover with ~200 complaints in 2025-2026 now under federal investigation. — [Fox 10 Phoenix](https://fox10phoenix.com/news/how-reported-hostage-load-moving-scam-stranded-arizona-couples-belongings)
- BBB: median reported moving-scam loss $350 (2023); "reincarnation" of revoked movers under new names. — [BBB study](https://bbb.org/MoverScams); [Newsweek 2023](https://www.newsweek.com/2023/02/10/feds-accused-issuing-licenses-steal-moving-company-scams-rise-1776939.html)
- Unverified: enforcement cases fell to 617 in 2025 from 3,843 — secondary blog only. — [FreightAmigo](https://www.freightamigo.com/en/blog/international-relocation/how-to-spot-rogue-movers-essential-guide-to-risks-and-protections-in-2026/)

#### Candidate 8: Rental junk-fee / lease-fee checker
- No federal long-term rental junk-fee rule; FTC ANPRM announced Jan 30, 2026, comments closed Apr 13, 2026; no proposed rule as of Oct 2026. — [Arnold & Porter](https://www.arnoldporter.com/en/perspectives/advisories/2026/02/ftc-prioritizes-hidden-fees-in-housing-rental-markets-amidst-broader-state-scrutiny-of-junk-fees); [Brynson](https://www.brynson.com/resources/ftc-rental-junk-fee-rule)
- 20+ states have rental junk-fee laws (as of Sept 2025); CO, CT, MN, NV, ME require all-in pricing; CA SB 611 phased in 2025 capping certain fees. — [Clark Hill](https://www.clarkhill.com/news-events/news/the-changing-legal-landscape-of-leasing-fees-coined-junk-fees/); [American Real Estate Journal](https://americanrealestatejournal.com/guides/rental-junk-fee-laws-2026)
- At least one tenant-side app (Redline) already markets fee pushback. — [Redline](https://redlineapp.net/blog/hidden-apartment-fees)

#### Candidate 9: Scam pre-check for households and older parents
- FTC: $15.9B reported fraud losses in 2025 (up from $12B+ in 2024), ~3M fraud reports; investment fraud $7.9B; imposter scams >1M reports, $3.5B. Full 2025 Data Book reportedly unpublished as of mid-2026. — [Crowdfund Insider](https://www.crowdfundinsider.com/2026/03/269398-us-ftc-reports-15-9-billion-in-consumer-fraud-losses-in-past-year/); [Verdict](https://verdict.news/regulatory/ftc-consumer-fraud-losses-hit-15-9b-despite-record-019d284a)
- Adults 60+ reported ~$3B losses in 2025 (vs $2.4B 2024); FTC estimates true losses $13.3B-$119.5B. — [RecordingLaw](https://www.recordinglaw.com/news/ftc-older-adults-fraud-report-2026/); [Wisevoter](https://wisevoter.com/world/us/2026/11/29/older-adults-report-3-billion-fraud-losses)

### Inferences
- **Scoring (my judgment, 1-5; widespread / pain $ / competition thinness / B2B fit / legal-risk safety):**
  - C1 Deposit protection: 5/3/4/4/4 — renter side is thin (one $19.99 app with ~11 ratings, a free OSS tool); PM side is saturated, so B2B should be "neutral evidence record" sold to PMs/realtors/relocation firms/renters-insurance carriers, or white-label to tenant unions/universities (off-campus housing offices already publish move-out guides: [UConn](https://offcampus.uconn.edu/moving)). Weakness: episodic (once per move) — subscription needs bundling (lease vault, renewal/rent-increase alerts, renters insurance proof).
  - C2 Insurance non-renewal navigator: 4/5/4/5/3 — high-dollar, deadline-driven, rising in specific regions. B2B: independent agents, mortgage servicers (force-placed insurance avoidance), realtors (closing risk), HOAs (master policy). Risk: giving insurance "advice" may require producer licensing; keep to documentation, remediation checklists, and referral.
  - C3 Warranty/insurance claim fighter: 4/4/4/3/3 — evidence that pushback works (BCA 76 vs 29). Pairs naturally with C4 to answer "pre-existing/lack of maintenance" denials. B2B awkward (warranty firms are the adversary); better B2B is realtors who gift warranties, or contractors.
  - C4 Home binder: 4/2/1/4/5 — saturated and low willingness to pay; only viable as a feature of C2/C3, or as a realtor/builder closing gift (B2B2C).
  - C5 AI hold/refund agent: 5/3/2/3/2 — fast-crowding (Pine, refundme, Hold For Me, CallZero) and DoNotPay precedent. Better as infrastructure inside C1-C3 than standalone.
  - C6 Car repair second opinion: 4/4/3/4/4 — B2B: fleets, employers' benefits, auto insurers, extended-warranty firms. Incumbents not fully mapped here (gap).
  - C7 Mover vetting: 3/4/4/4/4 — episodic; B2B via realtors, corporate relocation, apartment PMs at move-in.
  - C8 Junk-fee checker: 4/2/3/2/2 — legal-advice risk and fragmented state law; low recurring value.
  - C9 Scam pre-check: 5/4/2/4/4 — large and growing, but security/identity incumbents (Norton/Aura etc., not researched here) and banks dominate.
- **Composite thesis:** a "household evidence + deadlines" product (C1+C2+C3+C4) where the record is the moat: dated photos, receipts, maintenance logs, policy/lease docs, auto-calculated legal/contract deadlines, and generated (non-legal-advice) letters. Distinct from HomeZada/Dwellin (inventory/value) by being dispute- and deadline-oriented.

### Gaps
- No verbatim Reddit quotes, thread URLs, or upvote counts could be captured (Reddit and Pullpush blocked by tooling; see caveat at top). r/SomebodyMakeThis and r/AppIdeas "I would pay for..." posts remain unverified.
- No public MRR/indie revenue figures found for renter-side deposit apps, home-binder apps, or AI refund agents.
- Exact Q3 2026 renter vs owner household counts not retrieved (only 65.5% rate and 134M total).
- Car repair incumbents (RepairPal, Openbay, CarAdvise) and scam-protection incumbents (Aura, Norton, bank tools) not reviewed.
- HOA disputes (r/HOA) not researched in this pass; no data gathered.

## Key Question 2: What changed in 2025-2026 that opens a gap?

### Takeaway
Regulation shifted from federal rules to state laws plus FTC case-by-case enforcement (click-to-cancel vacated, rental junk-fee rule only at ANPRM), insurance pain concentrated into non-renewals in specific regions, reported fraud losses jumped ~30%, a well-known home-records app (Centriq) shut down, and consumer AI voice agents became real products.

### Cited Findings
- FTC Click-to-Cancel rule vacated by Eighth Circuit July 2025 on procedural grounds; FTC ANPRM March 2026 to revisit; enforcement continues under ROSCA/Section 5 (Amazon Prime settlement $2.5B, Sept 2025); ~30 states have auto-renewal laws. — [Jones Day](https://www.jonesday.com/en/insights/2026/05/ftc-revives-clicktocancel-rule-new-risks-for-subscription-businesses); [Gibson Dunn](https://www.gibsondunn.com/wp-content/uploads/2026/02/ftc-restarts-negative-option-rulemaking-after-eighth-circuit-vacatur-enforcement-under-rosca-continues.pdf)
- FTC Junk Fees Rule (effective May 2025) covers only short-term lodging and live-event tickets; long-term rental fee ANPRM Jan-Apr 2026, no proposed rule by Oct 2026. — [Arnold & Porter](https://www.arnoldporter.com/en/perspectives/advisories/2026/02/ftc-prioritizes-hidden-fees-in-housing-rental-markets-amidst-broader-state-scrutiny-of-junk-fees); [Brynson](https://www.brynson.com/resources/ftc-rental-junk-fee-rule)
- JCHS America's Rental Housing 2026 (Mar 2026, 2024 data): record 22.7M cost-burdened renter households (49%); 12.1M severely burdened; renters under $30k left with record-low $210/month after housing; middle-income ($45-75k) burden up 24.3 pts since 2001. — [JCHS press release](https://www.jchs.harvard.edu/press-releases/new-report-finds-cooling-rental-markets-affordability-crisis-deepens-renters); [JCHS blog](https://jchs.harvard.edu/blog/six-takeaways-americas-rental-housing-2026)
- Rental vacancy rose to 7.6% in Q3 2026 (from 7.1%) — softer market gives renters more leverage to dispute fees/deposits. — [NAHB](https://eyeonhousing.org/2026/10/homeownership-rate-rises-to-65-5/)
- Insurance: non-renewals up sharply 2018-2024 (NAIC); approved rate increases slowing to ~1.8% through July 2026 while some counties still +33%. — [actuary.info](https://actuary.info/insights/naic-2026-national-homeowners-mcas-nonrenewal-premium-analysis); [Insurify](https://insurify.com/homeowners-insurance/insights/rates-increase-first-half-2026/)
- Fraud: $15.9B reported 2025 vs $12B+ 2024. — [Crowdfund Insider](https://www.crowdfundinsider.com/2026/03/269398-us-ftc-reports-15-9-billion-in-consumer-fraud-losses-in-past-year/)
- Centriq shutdown Jan 31, 2026. — [RealEstateLedger](https://realestateledger.io/comparisons/homezada-vs-centriq)
- AI voice agents for consumers now exist and companies are preparing for them. — [Entrepreneur](https://www.entrepreneur.com/business-news/tech/your-customers-just-got-an-ai-agent-is-your-business-ready-to-talk-to-them); [The State of AI](https://www.thestateofai.com/news/ai-agents-calling-customer-service)

### Inferences
- Patchwork state law (deposits, junk fees, auto-renewal) is itself the opportunity: consumers can't know their rights per state; a rules engine that turns state law into deadlines and checklists is defensible content work. It also raises the cost of building it.
- Softer rental market (rising vacancy) plus record cost burden makes every withheld deposit or junk fee more painful and more contestable.

### Gaps
- No confirmed list of 2026 state security-deposit law changes was retrieved.
- No data on consumer adoption of AI voice agents.

## Key Question 3: Which incumbents are disliked or have gaps, and what are the legal risks?

### Takeaway
Home-records incumbents are weak (Centriq dead, HomeZada criticized for billing, complexity and paywalls) but the category is saturated with small apps. Deposit-inspection incumbents serve landlords. AI refund agents are early and unproven. DoNotPay's FTC order sets the rule: never claim to replace a lawyer without evidence.

### Cited Findings
- DoNotPay: FTC complaint Sept 2024; final order (5-0, early 2025) requires $193,000 relief, notice to 2021-2023 subscribers, and bans claims that it performs like a real lawyer without substantiation. — [FTC decision and order PDF](https://ftc.gov/system/files/ftc_gov/pdf/2323042_donotpay_decision_and_order_0.pdf); [ABA Journal](https://www.abajournal.com/news/article/robot-lawyer-website-donotpay-settles-ftc-claims-it-couldnt-deliver-on-promises); [Engadget](https://www.engadget.com/ai/donotpay-robot-lawyer-fined-193k-by-the-ftc-for-not-being-a-lawyer-223227153.html?src=rss)
- HomeZada / Dwellin / Centriq gaps — see Candidate 4 citations. — [RealEstateLedger](https://realestateledger.io/guides/best-homeowner-apps)
- Landlord-side inspection incumbents (zInspector, RentCheck, SnapInspect, TenantCloud from $35/mo). — [Rapid Eye comparison](https://rapideyeinspections.com/blog/best-tenant-guided-inspection-software/); [RentCheck](https://www.getrentcheck.com/)
- AI refund agents: success claims are vendor-only (refundme 92%). — [refundme.ai](https://www.refundme.ai/)
- Open design question for agents: should AI accept a mid-call compromise on the user's behalf? — [TechFlow](https://www.techflowpost.com/en-US/article/35718/ai-customer-service-calls-both-ends-ai)

### Inferences
- Legal-risk guardrails for any candidate: position as document organizer, evidence recorder, deadline calculator and letter template generator (user is author/sender); avoid "lawyer"/"legal advice" claims; route to attorney/tenant-union referral (a B2B revenue line). Insurance navigation may trigger producer-licensing rules if it recommends specific policies; partner with licensed agents.
- Rocket Money negotiation complaints and Thumbtack/Angi dislikes were not researched in this pass (gap) — Rocket Money is likely the saturation benchmark for bill negotiation/cancellation.

### Gaps
- No primary review mining of App Store/Trustpilot for HomeZada, Rocket Money, Thumbtack or Angi.
- No legal analysis of state unauthorized-practice-of-law rules for automated demand letters.
