# Funnel polish from Karl's phone walkthrough (Dec 8)

Karl tapped through the live funnel on his phone and circled 10 problems. This file covers each one: what changed, where it lives and what still has to be clicked in GHL or Calendly.

The code is in `paste/`. Paste it the same way as in the runbook (`05-karl-runbook.md`, Blocks C and D). If those blocks are already done, re-paste only the 4 files below.

| Paste file | Where in GHL |
|---|---|
| `paste/01-global-HEAD-tracking-code.html` | Funnel → Settings → Head tracking code (replace everything) |
| `paste/10-home-custom-code.html` | `/` page → Custom Code element (replace) |
| `paste/11-seat-setup-custom-code.html` | `/seat-setup` page → Custom Code element (replace) |
| `paste/15-book-call-custom-code.html` | `/book-call` page → Custom Code element (replace) |

`paste/02-global-BODY-tracking-code.html` did not change.

---

## What was fixed in code (tested on a 375px phone screen)

| # | Problem in Karl's screenshots | Fix |
|---|---|---|
| 1 | Home date pill broke into 3 stacked columns ("FREE LIVE CLASS · / WED, DEC / 9 · 8PM / ET") | One clean line on phones: `● FREE LIVE CLASS · WED, DEC 9 · 8PM ET` (`10`) |
| 2 | Home subheadline: a long block of text | Shorter and more concrete: *"In one live hour, I'll pick a high-paying offer, let AI create the content and build the system that pays you per lead, all on screen."* "No product. No inventory. No experience needed." now gets its own bold line (`10`) |
| 3 | Calendar asked for name, email and phone again | **Prefilled.** The header code remembers the name, email and phone from the registration form, and `/book-call` passes them to Calendly. Tested on the real Calendly page: Name, Email and "Best mobile number" (+1 630-340-9387) arrive filled in. Sources, in order: URL parameters, then GHL's own saved contact (`_ud`), then the form's submit message. If all three are missing, Calendly just asks as before (`01`, `15`) |
| 4 | Blank white box while the calendar loads | Branded "Pick your time" loader shows instantly and fades into the calendar. The calendar now opens directly, without waiting for Calendly's widget script first. The connection to Calendly is opened on `/seat-setup`, while they're still tapping, and again early on `/book-call`. The calendar box resizes to fit Calendly, so there's no double scrollbar (`01`, `15`) |
| 5 | ScoreUp Goat logo on the Affiliate Launchpad calendar | Hidden on the "Select a Day/Time" step with `hide_event_type_details` and `hide_landing_page_details`. Calendly still shows the account logo on the **details step**, whatever the embed says, so **Karl needs one setting** (Calendly section below) |
| 6 | `/book-call` headline and copy | Pill: `✓ SEAT SAVED · 1-ON-1 CALL UNLOCKED` (fits one line). Headline is personalized: **"Karl, you qualify for a free *1-on-1 launch plan* call."** (without a name: "You qualify for a free…"). Body: what they leave with, in 30 minutes, free, no pressure. Check row: 30 minutes · 100% free · Video call. Step hint: "Pick a day → pick a time → confirm · your details are already filled in" (`15`) |
| 7 | Survey slow to appear | Loader that looks like the survey shows instantly, survey loads at high priority, and the embed script no longer blocks the page. The survey server connection is opened from the header (`01`, `11`) |
| 8 | Next page after the survey | `/book-call` and `/starter-kit` are prefetched while they tap, so the redirect after the 5th tap opens instantly (`01`) |

### About the per-tap delay *inside* the survey
The survey's insides (the questions and the tap → next-question animation) run in GHL's own iframe on GHL's servers. Page code can't reach inside it. The fixes above make it appear sooner and make the next page instant. The remaining tap delay is GHL saving each answer. The fastest real fix is the GHL setting below. If it's still slow after that, the next step is a custom-coded survey that sends answers to GHL by webhook. That's a bigger build, so don't attempt it the day before class.

---

## GHL builder clicks (about 6 minutes)

### Registration form (Sites → Forms → registration form `c2Z9ioWYwUeLmnvK75ZS`)
Karl's phone screenshots show **Phone before Email**. That's why "Email is required" flashed red as soon as the email box was tapped: iPhone AutoFill filled phone, jumped ahead and the form checked the empty email field.

1. Field order: **First name → Email → Phone** (as in `04-forms-optimization.md` §1). With email before phone, iPhone's "AutoFill Contact" fills all three in one tap.
2. Email field: placeholder `you@example.com`.
3. Phone field: label `Mobile number`, placeholder `(555) 123-4567`, default country **US**. Keep the help text `We text you the live link + a reminder 1 hour before. No spam.`
4. Styles → **Custom CSS**, paste:
   ```css
   input,select,textarea{font-size:16px!important}
   ```
   (Under 16px, iPhone zooms in on every tap, which feels slow and jumpy.)

### Survey (Sites → Surveys → `JWiNQOWyz1Uskp0LSwpV`)
1. Question 4 text: `If this is a fit, how much are you ready to invest in yourself?` (drops "to get started").
2. Question 4, first option: `Under $1,000` → `Less than $1,000 right now`. Leave the other three **word for word** (`$1,000 to $2,000`, `$2,000 to $5,000`, `$5,000 or more`), because the /book-call routing rule matches those exact labels. No routing change needed.
3. Speed: Settings → turn **off** any slide or transition animation and any "show results"/"thank you" step. Keep auto-advance ON.

### Calendly (calendly.com → the ScoreUp/Goat account)
1. **Logo (only place it can be fixed):** Account → Branding → Logo. The logo is one per account, so it shows on both ScoreUp and Affiliate Launchpad calls. Pick one:
   - **Remove the logo** (quickest, neutral for both brands), or
   - move "Affiliate Launchpad Strategy Call" to its own Calendly account or team with the Affiliate Launchpad logo.
2. Optional (paid plan): Branding → turn off "Powered by Calendly" to remove the grey corner ribbon.
3. From `04` §4, if not done yet: make "If this works, what changes for you and your family?" **optional**.

---

## Check after pasting (on a phone, 2 minutes)
1. `class.affiliate-launchpad.com`: date pill on one line, new subheadline.
2. Register with a test email (First name → Email → Phone; AutoFill fills all three).
3. Survey: loader shows instantly; answer $2,000 to $5,000 + "Right away".
4. `/book-call`: headline says your first name; calendar appears with no white gap; pick a day and time → Name, Email and Mobile are already filled. **Don't book** (or book and cancel).
