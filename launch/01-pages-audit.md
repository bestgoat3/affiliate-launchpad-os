# Affiliate Launchpad funnel: pre-traffic audit (Sun Dec 6, 2026)

Scope: class.affiliate-launchpad.com, all funnel pages, tested on a 390x844 mobile viewport with Playwright against the live site.
Nothing was submitted, bought or booked. Tests used a mocked clock (`page.clock`) and throttling (6x CPU, about 1.6 Mbps).
Paste-ready code is in `launch/paste/`. Owner-only settings (GHL, Whop, Zoom, Calendly) are listed in section 5.

---

## 1. Date logic audit (task 1)

**How it works today**
- The header code computes `T` from `FIRST='2026-11-18'` plus `SKIP`. The class rolls to the next Wednesday once `now >= T + 90 min`.
- The header code also monkey-patches `Date.UTC`, so any call to `Date.UTC(2026,10,19,1,0,0)` returns `T`.
- The footer code (lines 44 and 97: sticky bar and exit popup), the home tick and the /youre-in tick all hardcode that Nov 19 01:00Z literal. They only show the right date because of that patch.

**Simulated results on the live site (mocked clock):**

| Time (ET) | Header `T` | What the user sees |
|---|---|---|
| Sun Dec 6, Mon Dec 7, Tue Dec 8 | Dec 9 8PM | Eyebrow is correct. The home countdown flickers to `0:00:00:00` (bug A). The form badge stays on "NOV 18" in 6 of 8 loads for the first 2–4 s (bug B). |
| Wed Dec 9, 7:55PM | Dec 9 8PM | Correct apart from bugs A and B. |
| Wed Dec 9, 8:00–9:30PM (live) | Dec 9 8PM | Home shows "DOORS OPEN IN 0 0 0 0" and still sends people through the 7-question survey and the upsells. /youre-in and /call-confirmed show `0 0 0 0` with no Join button (bug C). |
| Wed Dec 9 after 9:30PM, Thu Dec 10 | Dec 16 8PM | Everything rolls to "WED, DEC 16" and calendar links point to Dec 17 01:00Z. That is only right if a Dec 16 class and matching GHL reminder workflows exist (bug D). |

**Bugs**
- **A. Home countdown flicker (confirmed).**
  - GHL injects the header tracking code about 1.3 s after the page's own scripts. A `Date.UTC` setter trap logged the patch landing at 1333 ms, after home's inline tick had already run.
  - So home's tick keeps the real Nov 19 time and writes `00:00:00` every second. The footer's `cd()` overwrites it every 250 ms.
  - Sampled every 150 ms on the live site: `3:12:1:8 → 0:00:00:00 → 3:12:1:7 → 0:00:00:00`.
- **B. Stale first paint.**
  - On a throttled phone, the first 2–4 s show "WED, NOV 18", "Live on YouTube" and `0:00:00:00`.
  - The form badge is built by `cf()` with a hardcoded "Wed Nov 18" and only gets fixed if a later timer pass catches it.
  - Without JS, and in every link preview, the page says Nov 18 and YouTube.
- **C. No live mode.** During the class, no page links to `/live` prominently. The registration page still says "Doors open in" with zeros.
- **D. Two date engines.**
  - The footer `nextClass()` ignores `SKIP`. If the owner adds a skip date, the header shows one date while the calendar links and the /youre-in date show another.
  - The `.ics` and Google links carry `RRULE:FREQ=WEEKLY` and say "same link every Wednesday". Every registrant gets an endless weekly series in their calendar.
- **E. The lines 44/97 `T` "reaching zero".**
  - That literal (Nov 19, 2026) is already in the past, so it is zero from day one.
  - If the header code ever fails or loads late, the sticky bar and the exit popup say "We are live now" permanently.
  - With the patch, `T` is frozen when the page loads. A tab left open past 9:30PM keeps saying "We are live now" until it is reloaded.
- **F. Minor.** `etOff(d)` in `nextClass()` checks the time-zone offset at the current time of day, not at 8PM. This only matters on DST-change days, so it does not affect December.

**Fix (verified in a harness):** `paste/01` plus `paste/02` plus the page blocks.
- `window.AL_CLASS` / `AL_STATE()` become the single source of truth. The page-level ticks are deleted.
- Lines 44/97 read `window.AL_CLASS` lazily. Static text now says Dec 9 and Zoom, wrapped in `data-al-date` spans so it can still roll.
- Live mode: a Join button replaces the countdown, and a red "We are live" top bar links to `/live` on every non-registration page.
- The calendar entry is a single event with a dated UID and no `RRULE`.
- I re-ran the date matrix in a harness: page block first, header and footer injected 1.3 s later, which is the live load order. Result: no flicker; Dec 9 correct before the class; live mode from 8:00 to 9:30; rolls to Dec 16 at 9:35; no "Tuesday", "Nov 18", "YouTube" or "Coming soon" left.
- The harness does not reproduce GHL hydration. After pasting, check once on a real phone.

---

## 2. CRITICAL: fix before sending traffic

| # | Page | Problem | Evidence | Fix |
|---|---|---|---|---|
| C1 | `/live` (Zoom) | Likely capacity cap | `/live` 301-redirects to `us05web.zoom.us/j/83627065539`. A standard Zoom meeting holds 100 people (Basic and Pro), and Basic also has a 40-minute limit. The targets (1000+ registrations at a 25–35% show rate) mean 250–350 attendees for 90 minutes. **Owner: verify** the account has Large Meetings 500 or Zoom Webinars 500, or move to a webinar. If it is capped, this is the biggest leak in the funnel. | Zoom settings (section 5) |
| C2 | Home, /youre-in | Countdown flickers to zeros, and the first paint shows "NOV 18 / YouTube" | Section 1, bugs A and B | `paste/01`, `paste/02`, `paste/10`, `paste/14` |
| C3 | All pages | Empty `<title>`, no meta description, no og:title or og:image | `document.title === ""` on all 7 pages. The server HTML has only `og:type`. Shared links (SMS, IG, FB) show a bare URL and the tab has no name. | GHL page SEO settings (texts in section 5) |
| C4 | /seat-setup survey, slide 7 | Re-asks email and phone, and the SMS-consent box is **required** | Survey widget `JWiNQOWyz1Uskp0LSwpV`: `email`, `phone` and a required `terms_and_conditions` on the final slide. Contact fields at the end of a survey are a classic drop-off point, and this sits right before routing to the offers. Your own Terms and Privacy Policy say SMS consent is "never a condition", which this contradicts (compliance risk; I am not a lawyer). | Survey builder (section 5) |
| C5 | During class, all pages | No Join path while live | Bug C | `paste/02` (live mode) |
| C6 | /starter-kit and /prompt-pack, then Whop | Buyers may never reach /youre-in | Both buttons do open the right hosted checkout: Starter Kit at **$27** (`plan_xBabn0RvYtEAY`), Prompt Pack at **$17** (`plan_y9xgSWk4oQoWo`). Product names and prices match. After paying, the buyer stays on Whop. Your 8% best buyers then miss the calendar add, Telegram and the mini course. The inline embed (`alDone` redirect) is dead code because a capture-phase listener redirects first. | Whop redirect setting (section 5). `paste/12` and `paste/13` put the Whop URL in the button's `href`, so it works even before JS loads. |
| C7 | Footer code | Lines 44/97 depend on the `Date.UTC` patch | Bug E | `paste/02` |

**About the empty `whop-checkout-plan-id`:** not empty in the live DOM (`[plan_xBabn0RvYtEAY]`). It looked empty only because the source string is `'+PLAN+'`. That block is dead code anyway, and `paste/12` removes it.

**Not verifiable here:**
- The Whop card fields read "Unavailable" in the sandbox, and `js.whop.com` is blocked by the proxy. Do one real test purchase on a phone, then refund it.

---

## 3. HIGH

| # | Page | Problem | Evidence | Fix |
|---|---|---|---|---|
| H1 | /book-call | Qualified leads face a second gate that repeats 2 survey questions | The survey already asks "When do you want to get started?" (`start_timeline`) and the $2,000 investment question, and routes $2,000–5,000 / $5,000+ to /book-call. /book-call then asks both again, and "In a few months" disqualifies the lead to the Starter Kit. Extra steps before a calendar reduce bookings (judgment, widely observed). This works directly against the 5% call target. | `paste/15`: Calendly shows immediately. Move the "just exploring" filter into the survey logic (section 5). |
| H2 | /book-call | Wrong Calendly prefill | The gate sends `a3=<investment answer>`. In Calendly, `a3` is custom question 3, "Who else is part of a decision like this for you?" (single-select), so the value is invalid and ignored. The survey's static redirect does not pass `name` or `email`, so they are never prefilled. | `paste/15` drops `a3`. It prefills `name`, `email` and `a1`=phone, plus UTMs, when they are present in the URL. |
| H3 | /book-call | The disqualify message says "Tuesday" | The DQ HTML is inserted after the Tue→Wed text walker has run. Live output: "come to the free class Tuesday already ahead". | `paste/15` removes the gate, and the source text is fixed. |
| H4 | /book-call | No route to class details for people who don't book | The page has no link to /youre-in, so $2,000+ leads who don't book never see the calendar add, Telegram or the join link. /call-confirmed is fine: it shows the class date, calendar, Telegram and mini course. | `paste/15` adds "Get your class join link and calendar invite". |
| H5 | Every page | No ad pixel | No `fbq`, `gtag` or TikTok code anywhere. If traffic is paid, the ads cannot optimize on registrations or purchases. | Add a pixel in GHL tracking (section 5) |
| H6 | Calendar links | Weekly `RRULE` with no end | Bug D | `paste/02` |
| H7 | Home | The form sits about 1,100 px down on mobile | Screenshot `v_.png`. The sticky "Save my seat" bar and the CTA button help. Best practice is a form or CTA in the first screen. | Judgment, optional: in GHL, move the card above the "What you'll learn" section, or shorten `.sub` on mobile |
| H8 | Survey | 7 questions, while the target is 70% completion | Every extra field costs completion (judgment, well-established form-CRO finding). Only `investment_ready` drives routing. | Optional: cut "What best describes you" and "Where are you located" if you don't use them for segmentation |

---

## 4. Stale or wrong text in source (task 3)

**Home (`home.custom.html`)**
- "FREE LIVE CLASS · **TUE, NOV 18**". Nov 18, 2026 was a Wednesday, so the weekday was wrong too.
- FAQ: "Live on **YouTube**".
- Final CTA: "**Tuesday, November 18** at 8PM ET. Live on **YouTube**."
- Form `data-form-name` and `title`: "Webinar Registration - **Nov 18**".
- Footer Privacy and Terms links point to `#`. JS patches them; the source should not rely on that.
- An inline tick with the Nov 19 literal (causes bug A).
- "In one hour" vs a 90-minute calendar block. Minor; keep it if the class really runs about 60 min plus Q&A.

**Footer code (`global_body`)**
- Form badge "Free · Live Wed **Nov 18**".
- Registration countdown label "**Doors open in**". Webinars have no doors; "Class starts in" is clearer.
- Calendar description "same link every Wednesday" plus the weekly `RRULE`.
- `nextClass()` ignores `SKIP`.

**Seat-setup:** "tailor **Tuesday's** training".

**Starter Kit:**
- "Show up **Tuesday**".
- "start from scratch on **Tuesday**".
- Dead `CHECKOUT_URL` and Whop embed code.

**Prompt Pack:** "follow along on **Tuesday**".

**/youre-in**
- `.when` "**Tuesday, Nov 18** / Live on **YouTube**".
- Calendar times `20261119T…`, UID `20261118`.
- "before **Tuesday**".
- Mini-course list:
  - Every item is marked "**Coming soon**" in the source.
  - Two old titles: "What this is and why it works" and "When to expect your first lead".
  - The JS swaps in the 5 live videos, but anyone without JS, or before hydration, sees "Coming soon".
- "an alert 1 hour and 10 minutes before" is ambiguous; the actual alarms are at 1 h and 10 min.

**/book-call**
- "**Tuesday's** free class".
- The DQ text says "Tuesday".
- Placeholder: "Our booking calendar is opening shortly… we'll send you a link".
- "When do you want to get started?" and the $2,000 question duplicate the survey.

**Compliance and disclaimers**
- **Present:** "Results vary and are not typical… don't guarantee any income" on every page; SMS HELP/STOP terms; Privacy Policy and Terms.
- **Risks (judgment, not legal advice):**
  1. The required SMS-consent box in the survey contradicts your own policy (C4).
  2. Scarcity claims must be literally true (FTC): "ONE-TIME OFFER · ONLY ON THIS PAGE", "LAST CHANCE · ONE-TIME PRICE", "spots are limited each week". Don't sell these later at the same price elsewhere.
  3. "$248 value" and "$81 value" anchors need a reasonable basis.
  4. "2M+ followers" must be accurate.
  5. The "live-only bonus" promise must actually be delivered live.
  6. The exit popup's "No thanks, I'll figure it out alone" is confirm-shaming. Low risk, but softening it costs little.
  7. Your Terms say "refund terms shown at checkout". Make sure the Whop product refund policy matches the 30-day guarantee on the pages.

---

## 5. Owner-only settings (no code)

1. **Zoom (C1):** confirm capacity of 500+ and no 40-minute limit. Open the meeting 15 minutes early, turn the waiting room off (or auto-admit), and turn "join before host" off.
2. **GHL page SEO (C3).** In each funnel step: Settings → SEO meta data.
   - `/`
     - Title: "Free Live Class: Get Paid Per Lead With AI | Wed 8PM ET"
     - Description: "Free live Zoom class with Karl. Watch the pay-per-lead system built live with AI. No product, no experience. Save your free seat."
     - Social image: a 1200x630 image with "FREE LIVE CLASS · WED DEC 9 · 8PM ET".
   - Other steps: "Personalize your class | Affiliate Launchpad", "One-time offer: AI Affiliate Starter Kit", "AI Prompt Pack", "You're registered | Affiliate Launchpad", "Book your strategy call", "Your call is booked".
   - Tick "noindex" on the offer and thank-you steps if GHL offers it.
3. **Survey `JWiNQOWyz1Uskp0LSwpV` (C4, H1)**
   - Slide 7: untick **Required** on the SMS consent checkbox.
   - Keep email and phone only if GHL needs them to match the contact. "Sticky contact" is on, so they prefill in the same browser. If your plan supports it, hide them instead.
   - Conditional logic: route to /book-call only if `investment_ready` ∈ {$2,000–$5,000, $5,000+} **and** `start_timeline` ≠ "Just exploring for now"; everything else goes to /starter-kit. Test both paths with a test contact, not on production data.
   - In the registration form's redirect, check whether GHL appends field values to the URL. If it can, add `?email={{contact.email}}&first_name={{contact.first_name}}&phone={{contact.phone}}` so Calendly prefills.
4. **Whop (C6):** for both plans, set the post-checkout redirect to `https://class.affiliate-launchpad.com/youre-in`. If that setting doesn't exist, put the class date, the `/live` link and the calendar link in the Whop purchase email or the product welcome message. Do one live test purchase on a phone, then refund it.
5. **Pixel (H5):** paste the Meta (or TikTok) pixel into GHL Header tracking. Fire Lead on /seat-setup page view (the registration's thank-you step). Fire Purchase from Whop, through Whop's pixel integration or a webhook.
6. **Rolling date (bug D):** after 9:30PM Dec 9 every page says "Wed Dec 16". If no Dec 16 class or reminder workflow exists, add `'2026-12-16'` to `SKIP` in `paste/01`, or pause traffic. Also check that the GHL reminder workflows use Dec 9.
7. **Calendly:** bookable days run only through Dec 12 (rolling 7-day window). That is fine for post-class demand. Consider blocking 7:30–10PM ET on Dec 9.

---

## 6. Conversion improvements, ranked by expected impact

**Show rate (25–35% target)**
1. **Zoom capacity (C1).** Everything else is moot if the room caps at 100.
2. **Reminder cadence (GHL workflow).** Send email plus SMS at signup, the day before, the morning of, 1 h before, 10 min before, at "we're live", and at "+5 min, we started". This is standard webinar practice: SMS and the last-hour reminders drive most attendance (ON24 and Zoom webinar benchmark reports, commonly cited). Phone is already required on registration; keep it.
3. **Live-mode Join button and top bar (C5, shipped in `paste/02`).** Catches late arrivals from the thank-you and offer pages.
4. **Route buyers and non-bookers to /youre-in (C6, H4).** The calendar add, Telegram and mini course are your show-up drivers.
5. **The "Will there be a replay?" FAQ answer** ("Plan to be there live"). It is in `paste/10`. Judgment: presenting the class as live-only raises attendance, but don't claim "no replay" if you will send one.

**Registration rate**
1. **Trustworthy first paint and link previews (C2, C3).** A past date or "YouTube" on cold traffic is a credibility killer.
2. **Form or CTA in the first mobile screen (H7).** Above-the-fold CTA is standard landing-page practice (judgment on size of effect).
3. Keep the form at 3 fields (first name optional, email, phone). Don't add more.

**Survey completion (70% target)**
1. **Remove the required consent box and the re-asked contact fields from slide 7 (C4).** This is the largest single drop-off risk.
2. Fewer questions (H8). Keep the "7 questions · ~60 sec" label accurate if you cut any.

**Bridge offers and calls**
1. **No second gate on /book-call (H1)** and correct prefill (H2).
2. Buy buttons with a real `href` (`paste/12`, `paste/13`), so a tap before JS loads still reaches Whop.

---

## 7. Paste files: what goes where

All are full replacements: select all of the old code, then paste. Back up the old code first.

| File | GHL location |
|---|---|
| `paste/01-global-HEAD-tracking-code.html` | Funnel → Settings → Head tracking code (replace all) |
| `paste/02-global-BODY-tracking-code.html` | Funnel → Settings → Body / Footer tracking code (replace all) |
| `paste/10-home-custom-code.html` | Step "/" (free-class) → the Custom Code / HTML element holding `<div class="al">` |
| `paste/11-seat-setup-custom-code.html` | Step /seat-setup → same element |
| `paste/12-starter-kit-custom-code.html` | Step /starter-kit → same element |
| `paste/13-prompt-pack-custom-code.html` | Step /prompt-pack → same element |
| `paste/14-youre-in-custom-code.html` | Step /youre-in → same element |
| `paste/15-book-call-custom-code.html` | Step /book-call → same element |

**Paste order:** 01 and 02 first. They are backward-compatible, so the old page blocks keep working. Then paste the page blocks.

**After pasting:**
- Hard-refresh / and /youre-in on a phone. Check: Dec 9, Zoom, a countdown that never shows zeros, and that the Starter Kit button opens the $27 Whop page.
- **Weekly maintenance:** the static text in the page blocks says Dec 9. JS rolls it automatically, but for link previews and no-JS visitors, update the static text and `FIRST` each week.
