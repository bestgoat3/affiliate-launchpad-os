# Forms: qualify leads with no friction and no double-asking

Status: these are specs for the GHL and Calendly builders. The GHL API can read forms and surveys but cannot edit them, so they're changed in the UI.
Reviewed from live config on Dec 6: registration form `c2Z9ioWYwUeLmnvK75ZS`, survey `JWiNQOWyz1Uskp0LSwpV`, `/book-call` page gate, Calendly "Affiliate Launchpad Strategy Call".

## The rule
Ask each thing **once**, at the point where it's easiest to answer and where we need it.

| Data | Asked today | Asked after fix |
|---|---|---|
| First name, email, phone | Registration form **and** survey last slide (**twice**) | Registration only. The survey's email is prefilled and only confirmed |
| SMS consent | Registration (optional) **and** survey (**required**, which contradicts your Terms) | Registration only, optional, unchecked |
| Investment | Survey **and** /book-call gate (**twice**) | Survey only |
| Start timeline | Survey **and** /book-call gate (**twice**) | Survey only |
| Phone | Registration **and** Calendly (**twice**) | Calendly prefilled from the URL (if prefill fails, Calendly still asks, as a fallback) |
| Daily time, location | Survey | **Removed.** Location comes from the phone country code; daily time is asked on the call |

Result: the survey goes from 7 questions plus a contact slide to **5 taps**, and the call path goes from 2 gates to **straight into the calendar**.

---

## 1. Registration form (page `/`). 3 fields, about 20 seconds

**GHL: Sites → Forms → "Webinar Registration - Nov 18"**

1. Rename the form to `Webinar Registration - Weekly Class` (internal name only).
2. Field order: **First name → Email → Phone → consent → button.** Email placeholder `you@example.com`; Phone label `Mobile number`, placeholder `(555) 123-4567`, default country US; form Custom CSS `input,select,textarea{font-size:16px!important}` (stops iPhone zoom).
3. Set **First name to Required.**
   - Every reminder says "Hey {{first_name}}". A blank name sends "Hey ," and looks like spam, which hurts show-up.
   - It's the easiest field anyone fills.
4. **Phone stays Required.** SMS reminders are the biggest show-up driver.
   - Phone help text: `We text you the live link + a reminder 1 hour before. No spam.`
5. **Consent checkbox: Optional, and never pre-checked.** That's what the law requires; it also builds trust.
6. Button: `Save My Free Seat →` (keep). Under the button: `100% free · Takes 20 seconds`.
7. **Hidden fields for tracking which account sent each lead.** Without these you can't tell which of your 30 accounts or posts drive signups.
   - Add hidden fields: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`. GHL fills these from URL parameters.
   - Use one bio link per account, for example:
     `https://class.affiliate-launchpad.com/?utm_source=instagram&utm_medium=social&utm_campaign=dec9&utm_content=ig1`
     (`ig1..ig5`, `tt1..tt5`, `fb1..fb5`, `th1..th5`, `x1..x5`, `yt1..yt5`)
   - For DMs and story replies, add `&utm_term=dm`.
   - The survey and page redirects keep these on the contact automatically.

## 2. Survey (`/seat-setup`). 5 taps, about 30 seconds

**GHL: Sites → Surveys → "Seat Setup Survey - Nov 18"**

Settings:
- Rename to `Seat Setup Survey - Weekly Class`.
- **Back button: ON** (it's off today, which strands anyone who mis-taps).
- Progress bar: ON (keep). Auto-advance on tap: ON (keep). Sticky contact: ON (keep; this is what prefills the email).

Slides, one question each, in this order. Easy and identity questions first, the money question 4th: by then they've built momentum.

| # | Question (keep exact field) | Options (unchanged) |
|---|---|---|
| 1 | What best describes you right now? | (keep all 5) |
| 2 | Have you made money online before? | (keep all 4) |
| 3 | What would you like this to pay you each month within 6 months? | (keep all 4) |
| 4 | If this is a fit, how much are you ready to invest in yourself? | Less than $1,000 right now · $1,000 to $2,000 · $2,000 to $5,000 · $5,000 or more (top 3 labels unchanged: routing matches them; see `10-funnel-polish.md`) |
| 5 | When do you want to get started? **+ Email (prefilled)** | Right away, I'm ready now · In the next 30 days · Just exploring for now |

**Delete:**
- the "How much time can you give this each day?" slide
- the "Where are you located?" slide
- the **Phone** field and the **T&C / SMS consent** field on the last slide

**Keep Email** on slide 5:
- Label it `Confirm your email (we send your class link here)`.
- It's prefilled by sticky contact, so it costs one glance, and it's what ties the answers to the right contact.
- **Test once:** register with a test email, take the survey and confirm the answers land on that same contact. If they do, you can try hiding Email too.

**Routing (Survey → Settings → Conditional logic), replace both rules with:**
1. **To /book-call** if *Investment* is `$2,000 to $5,000` **or** `$5,000 or more` **AND** *Start* is **not** `Just exploring for now`.
2. **Everything else → /starter-kit.** Set this as the survey's default "on submit → redirect URL" `https://class.affiliate-launchpad.com/starter-kit`, so nobody ever lands on the dead-end "Thank you for your feedback" box.

Why: "$2K+ but just exploring" leads are the classic call no-show. They now get the $27 path and the class instead of taking a call slot.

Page text above the survey: already changed in `paste/11-seat-setup-custom-code.html` to "5 quick taps (about 30 seconds)".

## 3. `/book-call` page: no second gate

- Use **`paste/15-book-call-custom-code.html`** (Calendly opens immediately).
- Don't use 15b. It re-asks the timeline and investment questions, which is exactly the double-asking we're removing. Section 2's routing now does that filtering.

## 4. Calendly "Affiliate Launchpad Strategy Call"
(Turned back **ON** today; it was off, so $2K+ leads couldn't book. Slots are open daily through Dec 12, and class time is blocked.)

Calendly → Event type → Booking form:

| Question | Change |
|---|---|
| Best mobile number | Keep, required. Prefilled from the URL when available |
| What has stopped you from making real money online? | Keep (single tap; gold for the call) |
| Who else is part of a decision like this? | Keep (prevents "I need to ask my spouse" on the call) |
| If this works, what changes for you and your family? | **Make OPTIONAL.** A required essay box is the #1 booking-form drop-off |
| Will you show up on time, ready to make a decision? | Keep (single tick; commitment raises show rate) |

Also set:
- Calendly reminders (Workflows): SMS **and** email at 24h and 1h, plus a "meeting starts in 10 min" email.
- Confirmation page: redirect to `https://class.affiliate-launchpad.com/call-confirmed`.

---

## 5. Highest-impact conversion moves across the funnel (ranked)

| # | Area | Move | Why it matters |
|---|---|---|---|
| 1 | Show rate | **Publish FC1 workflows** (Zoom capacity verified OK: Webinars 500) | Nothing else matters if reminders never send |
| 2 | Survey completion | Section 2: 5 taps, no re-asked contact or consent | Removes the biggest drop-off point, right before the $27 offer |
| 3 | Call bookings | Section 2 routing + Section 3 no-gate page + Section 4 optional essay | One qualification step instead of three |
| 4 | Registration | Correct date on first paint + link previews (`paste/01`, `paste/02`, `paste/10`; SEO titles in `01-pages-audit.md` §5.2) | Cold traffic sees "Nov 18 / YouTube" for 2–4 seconds today |
| 5 | Registration | Per-account tracked links (Section 1, step 7) | Lets you double down on the accounts and posts that actually convert |
| 6 | Show rate | Live-mode "Join now" button + red bar on every page during class (`paste/02`) | Late arrivals today see "0 0 0 0" and no way in |
| 7 | Bridge sales | Whop post-purchase redirect → `/youre-in` (`01-pages-audit.md` §5.4) | Buyers currently may never see the class details or the Telegram link |
| 8 | Close rate | Class-only bonus + Fri Dec 11 10PM deadline + self-expiring replay (`03-messaging-playbook.md`, `paste/20`) | A real reason to decide now, honestly enforced |
| 9 | Story replies | DM playbook in `03-messaging-playbook.md` §5, using `utm_term=dm` links | Lets you measure the 20–25% story-reply goal instead of guessing |

All targets are goals, not guarantees. These changes remove the leaks that would make them impossible.
