# Reddit Pain Points: Job Search, Careers, Side Hustles, Freelancing, Gig Work, Solo/Small Business (US, as of Dec 2026)

> **Important method caveat (read first):** Direct access to Reddit was blocked in this research session. www.reddit.com, old.reddit.com and the Pushshift mirror api.pullpush.io were all refused by the egress proxy, and axios.com failed to resolve. `site:reddit.com` web searches returned no Reddit threads. **So this file contains NO verbatim Reddit quotes with thread URLs or upvote counts.** "Users' words" below come from review sites (Trustpilot, G2, the Intuit Community forum), survey reports, and secondary write-ups of Reddit discussion. Most of those sources are vendor blogs, so treat their claims accordingly. A follow-up pass with Reddit access is needed to get thread URLs, engagement numbers and "I would pay" quotes.

---

## Q1. What is complained about repeatedly, and which candidate problems fit B2C subscription + B2B?

### Takeaway
I identified eight candidate problems with survey or review-level evidence. The least crowded, best fit for B2C plus B2B are:
- **#2:** the post-layoff transition assistant
- **#6:** compliance plus scam-mail triage for new LLC owners
- **#4/#5:** freelancer payment enforcement and scope-change control
- **#3:** gig-worker tips, mileage and quarterly-tax tracking after the 2025 OBBBA changes, which is moderately crowded but newly disrupted

Two areas are crowded:
- **#1:** ghost-job detection and job-application tracking. Detection is nascent but trackers are crowded.
- **#8:** generic solopreneur bookkeeping. The incumbent is disliked, but the alternatives are saturated.

### Cited Findings

#### Candidate 1: Ghost jobs, ghosting and low application ROI (job seekers)

**How widespread**
- ResumeBuilder's Ghost Jobs Report found that 86% of job seekers had encountered a ghost job within the past two years — [CPA Practice Advisor, Apr 2026](https://www.cpapracticeadvisor.com/2026/04/30/ghost-jobs-still-haunting-67-of-job-seekers-report-finds/182536/), via [search summary](https://resumegenius.com/blog/job-hunting/hiring-trends-report-2026).
- The headline of the same CPA Practice Advisor article says ghost jobs "still haunt 67% of job seekers" — [CPA Practice Advisor](https://www.cpapracticeadvisor.com/2026/04/30/ghost-jobs-still-haunting-67-of-job-seekers-report-finds/182536/). The 86% and 67% figures differ, probably because they measure different things.
- Huntr's Q1 2026 survey of 593 active job seekers: 93% said they had applied to a posting they believed was fake or never meant to be filled — search summary citing [Axios, Aug 21 2026](https://www.axios.com/2026/08/21/job-seekers-ai-hiring-ghost-jobs-trust). I could not open the article directly. Huntr sells a job tracker, so it has an interest in this finding.
- Greenhouse data puts ghost jobs at about 18–22% of posted jobs in a typical quarter — [Axios 2026](https://www.axios.com/2026/08/21/job-seekers-ai-hiring-ghost-jobs-trust). An earlier figure was "about one in five listings … since 2022" — [Axios 2024](https://www.axios.com/2024/09/24/greenhouse-job-ghosting-hiring-rejection-email).
- Ghosting during hiring:
  - 52% of job seekers reported being ghosted during the interview process (Greenhouse, 2024) — [Axios 2024](https://www.axios.com/2024/09/24/greenhouse-job-ghosting-hiring-rejection-email).
  - 32% said a company they applied to ghosted them (Employ, 2026 Job Seeker Nation) — [Pin blog](https://www.pin.com/blog/candidate-ghosting/).
- The arms race:
  - 22% of job seekers use bots to auto-apply, and 31% of Gen Z do (Greenhouse).
  - Ashby reports about 291 applications per hire, compared with about 100 in early 2021.
  - Source for both: [Axios Aug 2026](https://www.axios.com/2026/08/21/job-seekers-ai-hiring-ghost-jobs-trust), via search summary.
- 80% of job seekers worry about AI automating their field (Resume Genius, n=1,000) — [Resume Genius 2026](https://resumegenius.com/blog/job-hunting/hiring-trends-report-2026).

**Incumbents and gaps**
- AI auto-apply tools are widely disliked:
  - LazyApply: Trustpilot about 2.1/5 from 110 reviews (Nov 2026 snapshot), 58% one-star, with complaints about failed forms, slow support and slow refunds — [Teal](https://www.tealhq.com/post/lazyapply-reviews); [Trustpilot](https://nl.trustpilot.com/review/lazyapply.com).
  - Simplify: Trustpilot about 2.7/5 from 22 reviews, with complaints about refused refunds, charges after cancelling and wrong autofill answers — [remotejobassistant](https://www.remotejobassistant.com/blog/best-ai-auto-apply-tools-2026).
  - LinkedIn's terms prohibit automation — [studojo](https://studojo.com/blog/best-auto-apply-tools).
- Ghost-job detection is nascent. Existing efforts:
  - GhostBust (ghost score plus multi-board search plus tracking) — [ghostbust.us](https://www.ghostbust.us/)
  - Ghosted / Sendout (free tracker, paid filtering) — [ghosted.boo](https://ghosted.boo/)
  - A hackathon project that uses Reddit, Blind and Glassdoor reports and auto-marks a job as ghosted after 30 days — [GitHub ghostbusted](https://github.com/asaavi30/ghostbusted)
- Huntr is called "a strong job tracker but no auto-apply" — [resumly](https://www.resumly.ai/alternatives/huntr-alternatives). Job trackers (Teal, Huntr and many others) are a crowded space.

#### Candidate 2: Post-layoff "what do I do now" transition (r/layoffs, r/jobs, r/personalfinance)
- **Deadlines people miss:**
  - COBRA election window: 60 days.
  - First COBRA premium: due within 45 days of election.
  - Unemployment claims in most states take effect the week you file, so delay costs money.
  - Whether severance delays unemployment benefits varies by state.
  - Sources: [HRGet](https://hrget.com/layoffs/what-to-do-after-layoff/); [copilotinterview](https://copilotinterview.com/blog/first-week-after-a-layoff-checklist); [itechguides](https://www.itechguides.com/your-first-30-days-after-a-tech-layoff-a-benefits-equity-and-job-search-checklist/).
- **Recurring advice:**
  - Don't sign severance the same day, and ask for the review deadline in writing.
  - Compare a Marketplace plan with COBRA in week 1.
  - Don't touch your 401(k).
  - Save pay stubs and equity statements before access ends.
  - Source: [HRGet](https://hrget.com/layoffs/laid-off-what-to-do-first-complete-checklist/).
- **Current solutions** are static checklist and SEO sites, not stateful tools: [gotlaidofftoday.com](https://gotlaidofftoday.com/), [layoffnext.com](https://www.layoffnext.com/laid-off-today), [afterlayoff.online](https://afterlayoff.online/). These sites are thin, fragmented and state-agnostic.
- **2026 context:** Upwork itself ran large workforce reductions in 2024 and 2026 — [Wikipedia: Upwork](https://en.wikipedia.org/wiki/Upwork). I found no aggregate layoff statistics for 2026 in this session (see Gaps).

#### Candidate 3: Gig-worker taxes (tips deduction, mileage, quarterly estimates) after QuickBooks Self-Employed (QBSE) and the 2025 OBBBA

**What changed in 2025–2026**
- **1099-K threshold** reverted to $20,000 and 200 transactions, with no inflation adjustment — [IRS FAQ](https://irs.gov/newsroom/irs-issues-faqs-on-form-1099-k-threshold-under-the-one-big-beautiful-bill-dollar-limit-reverts-to-20000).
- **1099-NEC/MISC threshold** rose from $600 to $2,000 for payments made on or after Jan 1, 2026, and will be inflation-indexed from 2027 — [Patriot Software](https://www.patriotsoftware.com/blog/accounting/1099-reporting-threshold/); [CPA Practice Advisor](https://cpapracticeadvisor.com/2025/07/30/one-big-beautiful-bill-act-changes-1099-thresholds/165863/).
  - Implication: more gig and freelance income will arrive with no form at all, so self-tracking matters more.
- **"No tax on tips":**
  - Deduction of up to $25,000 for tax years 2025–2028. It is income tax only: Social Security and Medicare (FICA) and self-employment (SE) tax still apply — [The Conversation](https://theconversation.com/what-gig-workers-and-employees-who-get-tips-need-to-know-about-the-new-no-tax-on-tips-tax-break-276824); [TaxAct](https://blog.taxact.com/no-tax-on-tips-explained/).
  - Self-employed filers report tips on Schedule C and claim the deduction on Schedule 1-A — [gigwisetax](https://www.gigwisetax.com/blog/tips-deduction-gig-workers-2026).
  - **Sources conflict on whether gig drivers qualify.** Some say app-based delivery and rideshare drivers are on the list of qualifying occupations; others advise assuming they don't until the IRS confirms — [sideincomefinder](https://sideincomefinder.com/blog/no-tax-on-tips-2026-gig-worker-25k-deduction-guide/); [countrytaxcalc](https://www.countrytaxcalc.com/tax-guides/usa/gig-delivery-tips-tax-guide-2026/).
  - Cash tips leave no platform trail, and only reported tips qualify — [FedLaws](https://fedlaws.org/no-tax-on-tips-for-gig-workers-deduction-reporting-and-records/).
  - This confusion is a fresh opening for a product.
- **QBSE sunset:** Intuit stopped selling it to new customers, pulled the app from the stores (reported date: March 24, 2024), and moved users to QuickBooks Solopreneur at about $20/month. Competitors report missing receipts and a 12-month history cap after migration, which I could not verify independently — [getkronos](https://getkronos.io/answers/what-happened-to-quickbooks-self-employed); [clarybook](https://www.clarybook.com/blog/quickbooks-self-employed-alternatives/).

**Crowding and baseline rules**
- Alternatives are crowded:
  - Everlance (about $9/month, free tier)
  - MileIQ (about $14/month)
  - Hurdlr
  - Stride (free)
  - Keeper ($199/year)
  - Keel (one-time $249.99)
  - Gridwise
  - Sources: [freelancerprofit](https://freelancerprofit.com/quickbooks-self-employed-alternatives/); [iluratechnology/keel](https://iluratechnology.com/keel/quickbooks-self-employed-alternatives/).
- In a Gridwise App Store review, a user's experience "wasn't good for keeping up with taxes," and the company's support replied to it — [App Store: Gridwise](https://apps.apple.com/us/app/gridwise-gig-driver-assistant/id1215991382?at=+&uo=4).
- Quarterly estimates baseline:
  - Required if you expect to owe at least $1,000.
  - A penalty applies if you pay less than 90% of the tax owed.
  - Common advice is to set aside 25–30% of income.
  - Sources: [Rocket Lawyer](https://www.rocketlawyer.com/the-briefing-room/estimated-taxes-for-freelancers-how-to-plan); [Fiverr Workspace](https://workspace.fiverr.com/blog/how-to-calculate-your-quarterly-taxes-as-a-freelancer).

#### Candidate 4: Freelancer late payment and non-payment (r/freelance, r/Upwork, r/graphic_design)
- **How widespread:**
  - 85% of freelancers experience late payment at least sometimes (Remote, State of Freelance Work 2025) — via [getinvoicefree](https://www.getinvoicefree.app/blog-freelance-late-payment-statistics.html). This is the most-cited figure, and I did not verify it against the original report.
  - 29% of invoices are paid at least a day late (Bonsai's analysis of more than 100k invoices) — via the same source.
  - 58% face non-payment or delays (Payoneer-based, secondary) — [Flexable](https://flexable.work/reports/freelancers-facing-payment-issues/).
  - Dutch survey (Knab, n=600): 48% experience late payment, averaging 18 days late, and 19% sometimes face hardship as a result — [NL Times Oct 2025](https://nltimes.nl/2025/10/26/nearly-fifth-freelancers-face-financial-problems-due-late-payments).
- **Reddit signal (secondary):** a freelance-subreddit research guide says payment chasing is the #1 most-discussed problem across freelance subreddits and scope creep is #2. It claims "no tool has fully solved client-side late payment (enforcement and automated consequences rather than just invoice tracking)" — [PainPointMap](https://www.painpointmap.com/blog/reddit-research-guide-freelancers). This is a blog opinion, not a survey.
- **Escalation advice:** past 30 days overdue, escalate. Small claims court is the last resort, and its limits vary by state — [damongo](https://damongo.com/how-to-handle-late-payments-and-difficult-clients-as-a-freelancer/); [raoura](https://www.raoura.com/blog/freelance-late-fees).

#### Candidate 5: Scope creep and change orders (freelancers, small agencies)
- Scope creep is reported as the #2 freelance-subreddit topic. Tools that prevent it "at the project management level (not just at the contract drafting stage) are consistently requested but poorly served" — [PainPointMap](https://www.painpointmap.com/blog/reddit-research-guide-freelancers).
- Current "solutions" are low-ticket kits:
  - a $39 Notion/Docs change-order kit — [Gumroad: ScopeGuard](https://humosync.gumroad.com/l/ScopeGuardKitChangeRequestsOS)
  - a $10 payment toolkit — [Gumroad](https://hindman.gumroad.com/l/getpaidfasterfreelancer)
  - a $19/month Claude Code plugin (FreelanceOS) — [glama.ai](https://glama.ai/mcp/servers/ggoo90w2in)
  - The market is thin and fragmented.

#### Candidate 6: New LLC owner compliance confusion and scam mailers (r/LLC, r/smallbusiness)
- **Scam mailers:** official-looking letters sell "BOI," "Certificate of Existence," "Annual Minutes" or "compliance" filings for $90–$250, while real state annual-report fees are often $0–$50 — [LLCGeek](https://www.llcgeek.com/founders/fake-llc-mailer-scam); [Northwest Registered Agent](https://northwestregisteredagentllc.substack.com/p/maggies-monday-minute-junk-in-my).
- Treasury's Office of Inspector General has confirmed the BOI scam scheme and urged businesses to discard the forms — [Mike Massey Law](https://mytxwills.com/llc-owner-watch-out-for-boi-fincen-scams-theyre-on-the-rise-beware/); [NC State Extension](https://ncfarmlink.ces.ncsu.edu/2025/01/scams-fraudulent-schemes-that-llc-owners-should-know-about).
- **Rule churn:** BOI reporting by US-formed companies was removed by FinCEN's 2025 interim rule. Per the law-firm source, "no action is required" for US-formed businesses — [Mike Massey Law](https://mytxwills.com/llc-owner-watch-out-for-boi-fincen-scams-theyre-on-the-rise-beware/). Verify the current status on FinCEN.gov.
  - Takeaway: rules change often and owners can't tell real notices from fake ones.
- **Market size:** 36.2M small businesses, of which 29.8M (82.3%) have no employees. Nonemployer firms nearly doubled, from 15.4M (1997) to 29.8M (2022) — [SBA Advocacy FAQ Feb 2026](https://advocacy.sba.gov/wp-content/uploads/2026/02/FINAL_FAQsAboutSmallBusiness_2026_012826.pdf).

#### Candidate 7: Paying to apply on freelance marketplaces (Upwork Connects ROI)
- Connects cost $0.15 each, with no free Connects (CEO letter) — [Habr](https://habr.com/ru/post/446532). That source is older, so the date is unverified.
- A community analysis estimates 50 proposals × 25 Connects ≈ $187.50 per job won. Connects are generally not refunded when a job expires without a hire — [Snipework](https://snipework.com/news/upwork-connects-cost-freelancer-concerns).
- Review quotes:
  - "They already take 15% of your earnings, so paying to apply feels petty" — [G2](https://www.g2.com/survey_responses/upwork-review-2921643).
  - Upwork "requires too many connects" — [Trustpilot](https://ie.trustpilot.com/review/upwork.com).
- Fee changes have "repeatedly drawn protests" on Twitter and Reddit — [Wikipedia: Upwork](https://en.wikipedia.org/wiki/Upwork).

#### Candidate 8: Solopreneur bookkeeping cost (QuickBooks price hikes), flagged as saturated
- Intuit Community posts:
  - A bookkeeper's costs rose from $1,106 (2021) to $4,149 (2026) and are "no longer affordable for us" — [Intuit Community](https://quickbooks.intuit.com/community/other-questions-9/longtime-customer-deeply-disappointed-by-quickbooks-pricing-and-forced-migration-90743).
  - A desktop user's cost went from about $400 every 4 years to about $6,700 every 4 years — [Intuit Community](https://quickbooks.intuit.com/community/other-questions-9/qb-desktop-price-increase-375055).
- Reported 2026 renewal increases of 13–25%. Sources disagree on the exact figure, and some are affiliate blogs — [tryorbye](https://www.tryorbye.com/products/quickbooks); [NerdWallet](https://www.nerdwallet.com/business/software/reviews/quickbooks-online).

### Inferences

**Candidate scorecard (my judgment, based on the evidence above):**

| # | Problem | Breadth | Competition | B2C sub fit | B2B angle |
|---|---|---|---|---|---|
| 2 | Post-layoff transition copilot: state-specific unemployment filing, COBRA vs Marketplace comparison with deadline countdowns, a severance-review checklist, and an equity/401(k) don't-panic guide, then a job-search plan | High (recurring layoff waves) | **Thin.** Only static checklist sites | Medium. Short tenure (2–6 months), so a 3-month pass is better than open-ended monthly | **Strong.** Employers buy it as a humane reduction-in-force benefit; outplacement firms, PEOs and HR platforms license it |
| 6 | New-LLC compliance calendar plus "is this letter a scam?" triage (photograph a mailer, check it against state and FinCEN rules) | 29.8M nonemployer firms | Medium. Registered agents (Northwest, ZenBusiness etc.) bundle reminders, but the scam check and plain-English rule-change alerts are weak | Good. Low price ($5–10/month), sticky annual cycle | **Strong.** Formation services, banks and fintechs, CPAs/bookkeepers (white label), and state SBDCs |
| 3 | Gig worker "tax-ready" tracker: cash-tip logging for the tips deduction, mileage, quarterly estimate nudges, and an alert for income arriving with no 1099 under the new $2k and $20k thresholds | Very high | **Crowded** (Everlance, Keeper, Hurdlr, Gridwise, Stride, Solopreneur), but the 2025 rule changes create a wedge on tips plus no-1099 income | Strong (proven $9–17/month) | Tax preparers, gig platforms, driver co-ops, credit unions |
| 4 | Late-payment enforcement for freelancers: automated escalation ladder, late-fee clauses, demand-letter and small-claims packet by state, client "payment reputation" | 48–85% affected | Medium. Invoicing tools (Bonsai, FreshBooks, HoneyBook) track but don't enforce | Good | Agencies paying subcontractors, accountants, freelancer unions and associations, collection partners (rev share) |
| 5 | Scope-change control: a "change order from a chat or email message" workflow | High among service freelancers | **Thin** (only $10–$39 kits) | Medium. Could merge with #4 into one "get paid in full" product | Small agencies, coaching programs for freelancers |
| 1 | Ghost-job filter plus application-ROI analytics (signals like posting age, reposts, headcount trends and crowd-reported ghosting) | Extremely high (67–93% exposure) | Trackers saturated; ghost detection nascent (GhostBust, Sendout) | Medium. Job seekers churn and are price sensitive | Universities and career centers, outplacement, workforce boards, coaches |
| 7 | Proposal ROI tracker for marketplace freelancers (Connects spent per win, job-quality scoring) | Medium | Thin, but the platform could block or copy it | Weak–medium | Freelancer coaching communities |
| 8 | Cheap bookkeeping for solopreneurs | High | **Saturated** | — | — |

- The strongest combinations for B2C plus B2B with thin competition:
  - **#2 (layoff copilot)**, where employers and outplacement firms are natural buyers and nobody owns the category.
  - **#6 (LLC compliance and scam shield)**, sold B2B2C through formation services and CPAs.
  - **#4 + #5 combined** as "get paid in full" for freelancers.
- **Regulation as a wedge:**
  - The NEC threshold rising to $2,000 means fewer 1099s and more unreported income risk.
  - The tips deduction requires tip records, especially for cash tips.
  - BOI churn feeds the scam mailers.
  - These 2025–2026 changes create urgency that incumbents (Intuit, platforms) haven't addressed for the gig and solo segment.
- **Ghost jobs** are the loudest pain, but the job-seeker market is crowded with AI tools and auto-apply products that have poor reputations. A differentiated product would need to sell "apply less, apply smarter" (verification and ROI), not volume.

### Gaps
- **No direct Reddit quotes, thread URLs or upvote counts.** Reddit and Pushshift mirrors were blocked by the proxy, and search engines returned no reddit.com results. Needed:
  - "I would pay" and "why doesn't this exist" threads from r/SomebodyMakeThis, r/recruitinghell and r/freelance
  - engagement figures
- I could not open the Axios Aug 2026 article (DNS blocked). Its stats come from a search summary only.
- No independent verification of the Remote "85% late payment" figure, or of migration problems with QBSE to Solopreneur.
- Eligibility of gig delivery and rideshare drivers for the tips deduction is contested between sources. Check IRS final regulations.
- I did not retrieve:
  - BLS contingent/alternative work arrangement figures
  - the Upwork "Freelance Forward" 2025/2026 headcount
  - 2026 layoff counts (Challenger, layoffs.fyi)
  - the MBO 2026 full-time independent figure
- I found no revenue numbers from founders or indie hackers for tools in these niches.

---

## Q2. Market size stats

### Takeaway
The US independent workforce is about 73–75M people, about 27.6M of them full-time. There are 29.8M nonemployer firms, which make up the solo-business base.

### Cited Findings
- **MBO Partners 2025:**
  - 27.6M full-time independents (27.7M in 2024, 13.6M in 2020).
  - Part-time independents fell to 7.9M (11.1M in 2022).
  - About 72.9M total independents.
  - Survey of 6,474 US adults, including 2,402 independents.
  - Sources: [MBO Partners](https://www.mbopartners.com/blog/news/the-rise-of-the-independent-workforce-key-insights-from-the-2025-state-of-independence-report); [Staffing Industry Analysts](https://www.staffingindustry.com/news/global-daily-news/number-of-independent-workers-rises-again-mbo-partners).
- **MBO 2026 report:** 74.9M independent workers, up from about 72.9M — [MBO State of Independence](https://www.mbopartners.com/state-of-independence) (search summary).
- **SBA:** 36.2M small businesses, 29.8M of them nonemployer — [SBA Advocacy](https://advocacy.sba.gov/wp-content/uploads/2026/02/FINAL_FAQsAboutSmallBusiness_2026_012826.pdf).

### Inferences
- The LLC/solo (about 30M) and independent-worker (about 75M) bases are large enough that even narrow segments, such as delivery drivers or first-year LLC owners, are multi-million-person markets.

### Gaps
- BLS gig counts, Upwork freelancer headcounts and a count of new LLC formations per year (Census Business Formation Statistics) were not retrieved.
