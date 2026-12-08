# Affiliate Launchpad funnel: pre-traffic audit (Sun Dec 6, 2026)

**How this was tested**
- Site: class.affiliate-launchpad.com, all funnel pages.
- Device: 390x844 mobile viewport, Playwright against the live site.
- Nothing was submitted, bought or booked.
- Date tests used a mocked clock (`page.clock`). Speed tests used a real clock with throttling (6x CPU, about 1.6 Mbps).
- Paste-ready code is in `launch/paste/`; where each file goes is in section 6. Owner-only settings are in section 5.

**What "verify" means here:** I could not observe it from the sandbox. The owner must check it.

---

## CRITICAL: fix before sending traffic

**C1. /live (Zoom): capacity. Verified OK.**
- **Evidence:** `/live` 301-redirects to `us05web.zoom.us/j/83627065539`. A standard Zoom meeting holds 100 people (Basic and Pro), and Basic also has a 40-minute limit. The targets (1000+ registrations at a 25–35% show rate) mean 250–350 people for about 90 minutes.
- **Status:** verified OK. The account has a Zoom Webinars 500 license, which covers 250–350 attendees for 90 minutes. No action needed.

**C2. Home: countdown flickers to zeros, and the first paint shows a past date.**
- **Evidence, flicker:**
  - GHL injects the header tracking code about 1.3 s after the page's own scripts. A `Date.UTC` setter trap logged the patch landing at 1333 ms.
  - Home's inline tick (`var t=Date.UTC(2026,10,19,1,0,0)`) runs first, so it keeps the real Nov 19 time and writes `00:00:00` every second. The footer's `cd()` overwrites it every 250 ms.
  - Live sampling every 150 ms: `3:12:1:8 → 0:00:00:00 → 3:12:1:7 → 0:00:00:00`. /youre-in has the same pattern in its code, but it did not flicker in my samples.
- **Evidence, past date:** on a throttled real clock, the first 2–4 s show "WED, NOV 18", "Wednesday, November 18 … Live on YouTube" and `0:00:00:00`. At 4 s they switch to Dec 9 and Zoom.
- **Evidence, form badge:** the badge is built by `cf()` with a hardcoded "Wed Nov 18". It shows Nov 18 until a later timer pass rewrites it.
- **No-JS and link previews:** both always show Nov 18 and YouTube.
- **Fix:** `paste/01` + `paste/02` + `paste/10` + `paste/14`.
  - Static text is now Dec 9 / Zoom, inside `data-al-date` spans so it still rolls.
  - The page ticks are deleted. One date source: `window.AL_CLASS`.
  - The countdown is protected by a MutationObserver, so any leftover old tick can't flash zeros.

**C3. All 7 pages: empty `<title>`, no meta description, no og:title or og:image.**
- **Evidence:** `document.title === ""` on every page. The server HTML has only `og:type`.
- **Impact:** shared links (SMS, IG, FB) show a bare URL, and the browser tab has no name.
- **Fix:** GHL SEO settings. Texts are in section 5.2.

**C4. /seat-setup survey, slide 7: re-asks email and phone, and SMS consent is required.**
- **Evidence:**
  - Survey `JWiNQOWyz1Uskp0LSwpV`, final slide: `email`, `phone` and `terms_and_conditions`, all with `data-required="true"`.
  - Contact fields at the end of a survey are a well-known drop-off point, and this slide sits right before routing to the offers.
  - Your Terms and Privacy Policy say SMS consent is optional and "never a condition", which this contradicts. Compliance risk; I am not a lawyer.
- **Fix:** survey builder. See section 5.3.

**C5. All pages during the class: no Join path.**
- **Evidence:** from 8:00 to 9:30PM ET Dec 9, home shows "DOORS OPEN IN 0 0 0 0" and still sends new registrants through a 7-question survey and two upsells. /youre-in and /call-confirmed show `0 0 0 0` with no Join button.
- **Fix:** `paste/02` adds a live mode.
  - Non-registration pages get a "We are LIVE now. Join the class" button in place of the countdown, plus a red top bar linking to `/live`.
  - The registration page shows the label "We are live right now".

**C6. /starter-kit and /prompt-pack: what happens after a Whop purchase is unverified.**
- **Evidence, checkout works:**
  - Clicking **Yes** on /starter-kit opens Whop hosted checkout for `plan_xBabn0RvYtEAY` ("AI Affiliate Starter Kit", **$27.00**).
  - /prompt-pack opens `plan_y9xgSWk4oQoWo` ("AI Prompt Pack", **$17.00**).
  - Both plans and prices are correct.
- **Evidence, the embed is dead code:**
  - The `whop-checkout-plan-id` attribute is **not empty** in the live DOM (`[plan_xBabn0RvYtEAY]`). It only looked empty because the source string is `'+PLAN+'`.
  - That inline embed never shows, because a capture-phase listener redirects to hosted checkout first. Its `alDone` → /youre-in redirect is therefore dead.
- **Risk:** whether buyers get back to /youre-in (calendar add, Telegram, mini course) depends on a Whop redirect setting I could not check.
- **Fix:**
  - Owner: set the Whop redirect (section 5.4) and do one real test purchase on a phone, then refund it.
  - `paste/12` and `paste/13` put the Whop URL directly in the button's `href` and remove the dead code, so a tap before JS loads still reaches checkout.
- **Sandbox limits:** card fields read "Unavailable" and `js.whop.com` is blocked by the proxy.

**C7. Footer code lines 44 and 97: a hardcoded `T` that is already zero.**
- **Evidence:**
  - `T=Date.UTC(2026,10,19,1,0,0)` is Nov 19, 2026, which is in the past. It is right only because the header monkey-patches `Date.UTC`.
  - If the header code fails or loads late, the sticky bar and the exit popup say "We are live now" permanently.
  - With the patch, `T` is frozen at page load. A tab left open past 9:30PM keeps saying "We are live now" until it is reloaded.
- **Fix:** `paste/02` reads `window.AL_CLASS` on every tick.

---

## HIGH

**H1. /book-call: a second gate repeats two survey questions.**
- **Evidence:**
  - The survey already asks "When do you want to get started?" (`start_timeline`) and the investment question, and routes $2,000–5,000 / $5,000+ to /book-call.
  - /book-call then asks the timeline again plus "can you invest $2,000+…". "In a few months" disqualifies the lead to the Starter Kit.
  - Extra steps before a calendar reduce bookings (judgment). This works against the 5% call target.
- **Fix, two options:**
  - **Default: `paste/15` (remove the gate).** Shows Calendly immediately. Use it together with the survey-logic change in section 5.3 (`04-forms-optimization.md` §2), so "just exploring" leads still go to the Starter Kit.
  - **`paste/15b` (keep the gate).** Fixes the bugs below only. Not recommended: it re-asks two survey questions (`04-forms-optimization.md` §3).

**H2. /book-call: Calendly prefill is broken.**
- **Evidence:**
  - The gate sends `a3=<investment answer>`. In Calendly (checked via the API), `a3` is the 3rd custom question, "Who else is part of a decision like this for you?" (single-select), so the value is invalid and ignored.
  - `name` and `email` are prefilled only if they are in the URL. The survey's redirect is a static URL, and whether GHL appends fields to it is unverified.
- **Fix:** 15 and 15b both drop `a3`. They add `a1`=phone and keep name/email when present. 15 also passes UTMs.

**H3. /book-call: the disqualify text says "Tuesday".**
- **Evidence:** the DQ HTML is inserted after the Tue→Wed text walker has run. Live output: "come to the free class Tuesday already ahead".
- **Fix:** 15 and 15b fix the source text.

**H4. /book-call: no route to class details for people who don't book.**
- **Evidence:** the page has no link to /youre-in, so $2,000+ leads who don't book never see the calendar add, Telegram or the join link. /call-confirmed is fine: it shows the class date, calendar, Telegram and mini course.
- **Fix:** 15 and 15b add "Get your class join link and calendar invite →". 15b also adds it to the DQ panel.

**H5. All pages: no ad pixel.**
- **Evidence:** requests logged at runtime on / went only to GHL, Google Fonts, Cloudflare and storage.googleapis.com. No facebook.net, googletagmanager or TikTok.
- **Impact:** if traffic is paid, the ad platforms cannot optimize on registrations or purchases.
- **Fix:** section 5.5.

**H6. Footer code: two date engines and a weekly calendar series.**
- **Evidence:**
  - The footer `nextClass()` ignores `SKIP`, so a skipped week would show one date in the header and another in the calendar links and the /youre-in date.
  - The `.ics` and Google links carry `RRULE:FREQ=WEEKLY`, so every registrant gets an endless weekly series.
- **Fix:** `paste/02` uses only `AL_CLASS` and creates a single event with a dated UID. Dropping `RRULE` is my judgment: the source comments describe a weekly class, so add it back if every registrant should get the series.

**H7. After 9:30PM ET Dec 9, everything rolls to "Wed Dec 16".**
- **Evidence:** at a simulated Dec 9 21:35 ET, all pages show Dec 16 and the calendar points to Dec 17 01:00Z.
- **Fix:** confirm a Dec 16 class and its GHL reminders exist. `SKIP` only moves the date to the next Wednesday; there is no "class ended / replay" state.

---

## NICE-TO-HAVE

**N1. Home: the form starts about 1,100 px down on mobile.**
- **Evidence:** screenshot `v_.png`. The sticky "Save my seat" bar and CTA mitigate this.
- **Suggestion (judgment):** move the form card higher, or shorten `.sub` on mobile.

**N2. Survey: 7 questions against a 70% completion target.**
- **Evidence:** only `investment_ready` and `start_timeline` (section 5.3) drive routing.
- **Fix (decided in `04-forms-optimization.md` §2):** the survey drops to 5 taps; the "daily time" and "Where are you located" slides are removed. The "7 questions · ~60 sec" label in `paste/02` now reads "5 quick taps · ~30 sec".

**N3. Home FAQ: no replay question.**
- **Suggestion (judgment):** add "Will there be a replay? Yes, for 48 hours (until Fri Dec 11, 10PM ET), but plan to be there live; the Q&A happens only in the room." The replay is confirmed (`paste/20`, `03-messaging-playbook.md` §3). This is not in the paste files yet.

**N4. Registration countdown label "Doors open in".**
- **Fix:** `paste/02` changes it to "Class starts in".

**N5. Calendly window.**
- **Evidence:** bookable days run only through Dec 12 (rolling window).
- **Status:** class time is already blocked in Calendly, and the event type is active (`04-forms-optimization.md` §4).

**N6. Exit popup "No thanks, I'll figure it out alone".**
- This is confirm-shaming. Low risk, but softening it costs little.

---

## 1. Date logic audit (task 1)

**Results on the live site (mocked clock, ET):**

| When | Header `T` | Visible result |
|---|---|---|
| Dec 6, 7, 8 | Dec 9 8PM | Correct date after JS runs. Home countdown flickers (C2); form badge on Nov 18 for the first seconds (C2). |
| Dec 9, 7:55PM | Dec 9 8PM | Correct, apart from C2. |
| Dec 9, 8:00–9:30PM | Dec 9 8PM | Countdown at zeros, "Doors open in", sticky bar says "We are live now", no Join button (C5). |
| Dec 9 after 9:30PM, Dec 10 | Dec 16 8PM | Everything says Dec 16 (H7). |

**Bugs:** C2, C5, C7, H6, H7. One minor extra: `etOff()` in `nextClass()` checks the time-zone offset at the current time of day, not at 8PM. That only matters on DST-change days, not in December.

**Verification of the fix (harness):**
- I served the paste blocks on the real URL using the live load order: page block first, header and footer injected 1.3 s later. Results:
  - **No flicker:** 0 of 60 samples at zeros before the class.
  - **Pre-class:** Dec 9 shown.
  - **8:00–9:30PM:** Join button and live bar.
  - **9:35PM:** rolls to Dec 16.
  - **Stale text:** no "Tuesday", "Nov 18", "YouTube" or "Coming soon" left.
- Mixed states were also flicker-free before the class: new 01/02 with the old page blocks, and the old 01/02 with the new page blocks. So **any paste order is safe**.
- Live mode needs the new 02.
- The harness does not reproduce GHL hydration. Check once on a real phone after pasting.

## 2. Funnel click-through on mobile (task 2)

- **/starter-kit "Yes":** opens Whop hosted checkout, `plan_xBabn0RvYtEAY`, "AI Affiliate Starter Kit" $27.00. Correct.
- **/prompt-pack "Yes":** opens `plan_y9xgSWk4oQoWo`, "AI Prompt Pack" $17.00. Correct.
- **Decline chain, clicked:** /starter-kit "No thanks" → `/prompt-pack`, then "No thanks" → `/youre-in`. Correct.
- **Survey routing (from the widget config):**
  - Under $1,000 and $1,000–2,000 → `/starter-kit`.
  - $2,000–5,000 and $5,000+ → `/book-call`.
- **/book-call:** after "This week" and "Yes, I have it set aside", the Calendly inline widget loads (`calendly.com/goatecommgmt/affiliate-launchpad-strategy-call`, December shown) with Dec 6–12 bookable. "In a few months" shows the Starter Kit DQ panel, with the "Tuesday" bug (H3).
- **New blocks:** I also checked that the Calendly iframe loads on a real clock with both new blocks (15 and 15b).

## 3. Stale or wrong text in source (task 3)

**Home**
- "FREE LIVE CLASS · **TUE, NOV 18**". Nov 18, 2026 was a Wednesday, so the weekday was wrong too.
- FAQ: "Live on **YouTube**".
- Final CTA: "**Tuesday, November 18** … Live on **YouTube**".
- Form name and title: "Webinar Registration - **Nov 18**".
- Footer links point to `#`.
- An inline tick with the Nov 19 literal.
- "In one hour" vs a 90-minute calendar block (minor).

**Footer code**
- Badge "Live Wed **Nov 18**".
- "**Doors open in**".
- Calendar text "same link every Wednesday" plus `RRULE`.
- `T` literals on lines 44 and 97.

**/seat-setup:** "tailor **Tuesday's** training".

**/starter-kit:** "Show up **Tuesday**"; "start from scratch on **Tuesday**"; dead Whop embed code.

**/prompt-pack:** "follow along on **Tuesday**".

**/youre-in**
- "**Tuesday, Nov 18** / Live on **YouTube**".
- Calendar times `20261119…`, UID `20261118`.
- "before **Tuesday**".
- Every mini-course item is marked "**Coming soon**", and two titles are old ("What this is and why it works", "When to expect your first lead"). JS swaps in the 5 live videos, but no-JS visitors see the old list.
- "alert 1 hour and 10 minutes before" is ambiguous (the alarms are at 1 h and 10 min).

**/book-call**
- "**Tuesday's** free class" and the DQ "Tuesday".
- Placeholder "Our booking calendar is opening shortly…".
- The timeline and $2,000 questions duplicate the survey.

**Compliance and disclaimers**
- **Present:** "Results vary and are not typical / no income guarantee" on every page; SMS HELP/STOP terms; Privacy Policy and Terms.
- **Risks (judgment, not legal advice):**
  1. C4: required SMS consent contradicts your own policy.
  2. Scarcity claims must be literally true (FTC): "ONE-TIME OFFER · ONLY ON THIS PAGE", "LAST CHANCE · ONE-TIME PRICE", "spots are limited each week".
  3. The "$248 value" and "$81 value" anchors need a reasonable basis.
  4. "2M+ followers" must be accurate.
  5. The "live-only bonus" must actually be delivered.
  6. The Whop refund policy must match the 30-day guarantee on the pages, since the Terms say refund terms are "shown at checkout".

## 4. Conversion improvements, ranked by expected impact

**Show rate (25–35% target)**
1. Zoom capacity (C1): verified OK (Webinars 500).
2. Reminder cadence in GHL workflows.
   - Send email plus SMS at signup, the day before, the morning of, at 1 h and 15 min before, at "we're live", and at "+10 min, we started". Exact copy and times: `03-messaging-playbook.md` §1 master timing table.
   - This is standard webinar practice; webinar platform benchmarks (ON24 and others) commonly find most attendance is driven by last-day and last-hour reminders.
   - Keep phone required on registration.
3. Live-mode Join button and bar (C5).
4. Getting buyers and non-bookers to /youre-in (C6, H4).
5. Live-only framing (N3, judgment).

**Registration rate**
1. Correct first paint and link previews (C2, C3). A past date or "YouTube" on cold traffic is a credibility killer.
2. Form higher on mobile (N1, judgment).
3. Keep the form at 3 fields.

**Survey completion (70% target)**
1. C4: remove the required consent and the re-asked contact fields. This is the largest single drop-off risk.
2. Fewer questions (N2).

**Bridge offers and calls**
1. Fix /book-call (H1–H4).
2. Buy buttons with a real `href` (C6).

## 5. Owner-only settings (no code)

1. **Zoom (C1).** Capacity verified OK (Webinars 500, no 40-minute limit). Waiting room off or auto-admit. Host joins 15 minutes early.
2. **GHL SEO (C3).** In each funnel step: Settings → SEO meta data.
   - `/`
     - Title: "Free Live Class: Get Paid Per Lead With AI | Wed 8PM ET"
     - Description: "Free live Zoom class with Karl. Watch the pay-per-lead system built live with AI. No product, no experience. Save your free seat."
     - Social image: 1200x630 with "FREE LIVE CLASS · WED DEC 9 · 8PM ET".
   - Other steps: "Personalize your class | Affiliate Launchpad", "One-time offer: AI Affiliate Starter Kit", "AI Prompt Pack", "You're registered | Affiliate Launchpad", "Book your strategy call", "Your call is booked".
3. **Survey `JWiNQOWyz1Uskp0LSwpV` (C4, H1).** Full spec: `04-forms-optimization.md` §2 (that file wins on forms).
   - 5 taps: delete the "daily time" and "Where are you located?" slides.
   - Last slide: delete the **Phone** field and the **T&C / SMS consent** field. Keep **Email**, prefilled by sticky contact (ON), and test once with a test contact.
   - Routing: /book-call when investment is $2,000+ **and** timeline ≠ "Just exploring for now"; everything else → /starter-kit (also the default redirect).
   - Check whether the redirect can carry `?email=…&first_name=…&phone=…` so Calendly prefills.
4. **Whop (C6).** For both plans, set the post-checkout redirect to `https://class.affiliate-launchpad.com/youre-in`. If Whop has no such setting, put the class date and the `/live` link in the purchase email. Then do one real test purchase and refund it.
5. **Pixel (H5).** Add the Meta or TikTok pixel to GHL Header tracking. Fire Lead on /seat-setup page view. Fire Purchase through Whop's pixel integration or a webhook.
6. **Dec 16 (H7).** Confirm the class exists, or pause traffic after the Dec 9 class.

## 6. Paste files: what goes where

All are full replacements: back up the old code, select all, then paste. Any order is safe (verified above).

| File | GHL location |
|---|---|
| `paste/01-global-HEAD-tracking-code.html` | Funnel → Settings → Head tracking code |
| `paste/02-global-BODY-tracking-code.html` | Funnel → Settings → Body / Footer tracking code |
| `paste/10-home-custom-code.html` | Step "/" (free-class) → the Custom Code / HTML element holding `<div class="al">` |
| `paste/11-seat-setup-custom-code.html` | Step /seat-setup → same element |
| `paste/12-starter-kit-custom-code.html` | Step /starter-kit → same element |
| `paste/13-prompt-pack-custom-code.html` | Step /prompt-pack → same element |
| `paste/14-youre-in-custom-code.html` | Step /youre-in → same element |
| `paste/15-book-call-custom-code.html` | Step /book-call → same element. **Default:** no gate. Use with the survey-logic change in 5.3. |
| `paste/15b-book-call-custom-code-KEEP-GATE.html` | Alternative to 15 (keeps the 2-question gate). Not recommended (`04-forms-optimization.md` §3). |
| `paste/20-replay-page.html` | New step /replay → one Custom Code element (see the comment at the top of the file). |

**After pasting:**
- On a phone, check / and /youre-in show Dec 9, Zoom, and a countdown with no zeros, and that the Starter Kit button opens the $27 Whop page.
- **Weekly maintenance:** the static text says Dec 9. JS rolls it automatically, but link previews and no-JS visitors need the static text and `FIRST` (in `paste/01`) updated each week.
