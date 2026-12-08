# A2P 10DLC (SMS) + email deliverability: status and exact fix

Checked Sun Dec 6 2026 from Karl's logged-in GHL and DNS.

## Current status (verified)
| Item | Status |
|---|---|
| A2P 10DLC (texts) | **Not registered.** GHL banner: "Your A2P 10DLC registration is incomplete/failed". Trust Center shows **"Start Registration"** (no brand or campaign on file). |
| Effect | US carriers block unregistered 10DLC texts. **Until approved, reminder texts will not deliver.** |
| Email domain | affiliate-launchpad.com. DNS at GoDaddy (ns01/ns02.domaincontrol.com), mail on Google Workspace |
| GHL sending domain | **Already set up and working:** `mg.affiliate-launchpad.com` (Mailgun via LeadConnector; SPF, MX and DKIM selector `mx` all published) |
| **Live test (Dec 6, 13:56 UTC)** | Sent from GHL via API to karl@affiliate-launchpad.com. Gmail result: **SPF pass, DKIM pass (d=mg.affiliate-launchpad.com), DMARC pass** (header.from=affiliate-launchpad.com). Landed in **Inbox** (labels INBOX, IMPORTANT, Updates), not spam, not Promotions. One-click `List-Unsubscribe` header present (meets Gmail/Yahoo bulk-sender rules). Links are tracked on your own domain (`email.mg.affiliate-launchpad.com`) |
| Reply-To | GHL sets it to `karl@mg.affiliate-launchpad.com`, so replies land in **GHL Conversations**, not Gmail. That's expected; answer replies there |
| Root SPF | Google only. Fine: GHL mail uses the `mg.` subdomain's own SPF |
| Google DKIM | Not set for your normal Workspace mail (`google._domainkey` empty). Optional; it protects your personal Gmail sends, not GHL. Needs your Google Admin password |
| DMARC | `v=DMARC1; p=none;`. Passing. Optional: add `rua=mailto:karl@affiliate-launchpad.com` for reports |

**Email verdict: no fix required for launch.** Sections 1a–1c below are optional hardening; 1d (content habits) still matters.

## Honest timeline
- No one can promise A2P approval. The carriers' vetting (The Campaign Registry) decides. We can remove every known rejection cause, below.
- Typical time: brand approval in minutes to 2 days; **campaign vetting is often several business days, sometimes 1–3 weeks.** So **plan Wednesday's show-up without SMS** and treat texts as a bonus if approved in time.
- Email is already authenticated and inboxing (see the live test above).

---

## 1. Email deliverability (optional hardening; already passing)

### 1a. GHL dedicated sending domain (ALREADY DONE as mg.affiliate-launchpad.com; skip)
GHL → Settings → **Email Services** → **Dedicated Domain** (label may read "Add Domain" / "Dedicated sending domain"):
1. Add the subdomain **`send.affiliate-launchpad.com`**. Use a subdomain so your Google Workspace mail is untouched.
2. GHL shows 3–5 DNS records (TXT for SPF, TXT for DKIM, MX, CNAME for tracking). Copy each one **exactly**.
3. GoDaddy → My Products → affiliate-launchpad.com → **DNS** → Add each record.
   - The host/name field gets only the part before `.affiliate-launchpad.com`. GoDaddy appends the domain itself; adding it twice is the #1 error.
   - TTL 1 hour.
4. Back in GHL, click **Verify**. Retry every 10 min until all records are green (usually under 1 hour).
5. Set it as the **default sending domain** for the location.
6. From name **"Karl from Affiliate Launchpad"**. From address **`karl@send.affiliate-launchpad.com`**. Reply-to **`karl@affiliate-launchpad.com`**, so replies reach your Gmail.

### 1b. Google Workspace DKIM (protects your normal mail and replies)
admin.google.com → Apps → Google Workspace → Gmail → **Authenticate email** → Generate new record (2048-bit) → add the TXT at GoDaddy (`google._domainkey`) → back in Google, **Start authentication**.

### 1c. DMARC: keep p=none for now, add reporting
GoDaddy DNS → edit TXT `_dmarc`:
`v=DMARC1; p=none; rua=mailto:karl@affiliate-launchpad.com; fo=1`
(Don't tighten to quarantine/reject during launch week.)

### 1d. Content and sending habits that keep mail out of spam
- **Pre-header test:** send each email to a Gmail and an Outlook/Yahoo address first. It must land in the Primary/Inbox tab.
- Keep emails mostly text: 1–2 links max, all on your own domain, no link shorteners, no image-only emails, no ALL-CAPS subjects, no "$$$", "guaranteed" or "make money".
- The unsubscribe link and the physical address (custom value `business_address`) are in every footer. Both are already in the playbook.
- The confirmation email asks people to **reply "YES"** or to drag it to Primary. Replies are the strongest inbox signal.
- **Warm-up:** the new sending domain starts with no reputation. Your volume (hundreds per day) is fine, but don't blast the full list in one minute. GHL's batch/drip setting: 100 per 5 minutes for any bulk send (e.g. re-inviting the 29 is fine as is).

---

## 2. A2P 10DLC: submit today, built to pass

### What Karl must supply (cannot be guessed; mismatches are the #1 rejection cause)
1. **EIN** (9 digits).
2. **Legal business name exactly as on the IRS EIN letter (CP-575)**, character for character, including "LLC" and punctuation.
3. **Business address exactly as registered with the IRS for that EIN.** If the IRS has the Plainfield address, use Plainfield here; the Oak Park address is for email footers only. A mismatch gets rejected.
4. Business type: LLC. Registration state: IL. Year founded.
5. Authorized contact: first and last name, title (Owner/CEO), **business email on the website's domain** (karl@affiliate-launchpad.com), mobile number.

If there is **no EIN**, register as **Sole Proprietor** instead: lower limits (1 number, about 1,000 texts/day to T-Mobile), but enough for this launch, and it needs only name, address, email and a mobile number for OTP verification.

### Brand form (GHL → Trust Center → A2P → Start Registration)
- Website: `https://class.affiliate-launchpad.com`. It's live and has the Privacy Policy and Terms with SMS sections.
- Vertical / industry: **Education**. Don't choose "Marketing" or anything affiliate-related.
- Stock symbol: none (private).

### Campaign form: wording chosen to avoid the "affiliate / lead-gen" rejection
Carriers reject affiliate marketing and lead-sharing programs. Your brand name contains "Affiliate", so the campaign must make clear it's **education with no data sharing**.

**Use case:** `Mixed` (event reminders + account notifications + occasional marketing of our own courses). If GHL offers only one, choose **Marketing**.

**Campaign description:**
> Affiliate Launchpad LLC is an online education company that runs free live training classes on Zoom about digital marketing. Students register on our website and opt in to receive text messages about their class: registration confirmations, reminders before the live class, the join link, the replay link, and occasional updates and offers about our own courses. We do not sell, rent or share phone numbers or opt-in data with any third party or affiliate, and we do not send messages on behalf of other companies.

**How users opt in (Message flow / Call-to-action):**
> Users opt in on our web form at https://class.affiliate-launchpad.com/ when registering for a free live class. The form has an unchecked, optional checkbox stating: "By checking this box, I consent to receive non-marketing text messages from Affiliate Launchpad LLC about my free class registration, reminders and account updates. Message frequency varies, message & data rates may apply. Text HELP for assistance, reply STOP to opt out." A separate optional checkbox covers marketing messages. Consent is not required to register. Privacy Policy: https://class.affiliate-launchpad.com/privacy-policy. Terms: https://class.affiliate-launchpad.com/terms.

(Copy the checkbox text **exactly as it appears live on the form**. The words must match character for character. Check the form before submitting.)

**Sample messages** (brand name, no shorteners, opt-out on #1):
1. `Affiliate Launchpad: You're registered for the free live class Wed Dec 9 at 8PM ET. Join link: https://class.affiliate-launchpad.com/live Reply STOP to opt out, HELP for help.`
2. `Affiliate Launchpad: Reminder, your free live class starts in 1 hour (8PM ET). Join here: https://class.affiliate-launchpad.com/live Reply STOP to opt out.`
3. `Affiliate Launchpad: The class replay is up until Fri 10PM ET: https://class.affiliate-launchpad.com/replay Reply STOP to opt out.`
4. `Affiliate Launchpad: Thanks for joining the class. Our community is open for new members this week: https://class.affiliate-launchpad.com/join Reply STOP to opt out.`

**Checkboxes:** embedded links **Yes**, embedded phone numbers **No**, age-gated content **No**, direct lending **No**, affiliate marketing **No** (we don't share data or send for others).

**Opt-in keywords:** START, YES. **Opt-in reply:** `Affiliate Launchpad: You're subscribed to class updates. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.`
**Opt-out keywords:** STOP, CANCEL, END, QUIT, UNSUBSCRIBE, STOPALL. **Opt-out reply:** `Affiliate Launchpad: You're unsubscribed and won't receive more texts. Reply START to resubscribe.`
**Help keywords:** HELP, INFO. **Help reply:** `Affiliate Launchpad: For help email karl@affiliate-launchpad.com. Msg & data rates may apply. Reply STOP to opt out.`

### Pre-submit cross-check (each must be YES)
- [ ] Legal name, EIN and address match the IRS letter exactly
- [ ] Website loads over HTTPS and shows the business name "Affiliate Launchpad LLC" in the footer
- [ ] Privacy Policy contains "No mobile information will be shared with third parties or affiliates for marketing or promotional purposes" (verified present)
- [ ] Terms page has the SMS Terms section: program name, frequency, rates, STOP, HELP (verified present)
- [ ] The opt-in checkbox on the live form is **unchecked by default** and **optional** (verified optional on the registration form; the survey's required consent box must be removed per `04-forms-optimization.md`)
- [ ] The consent wording in the campaign = the live checkbox wording
- [ ] Every sample message includes "Affiliate Launchpad" and matches the use case
- [ ] Contact email is on the website's domain, not Gmail

### After submitting
- Watch Trust Center status daily. If rejected, the reason code tells you which field to fix. Fix only that field and resubmit; there's no fee for brand corrections, but campaign re-vetting may cost a small fee.
- Fees are charged to the GHL wallet: brand registration and campaign vetting are one-time; the campaign is monthly. Make sure the wallet has funds and auto-recharge is on.

---

## 3. Show-up plan if texts aren't approved by Wednesday
1. **Email** (fixed above): the full reminder sequence still runs.
2. **Calendar:** /youre-in already has Apple, Google and Outlook buttons, and calendar alerts fire on the phone even without SMS. Push "add it to your calendar" hard in every email and DM.
3. **Telegram:** post the reminders and the live link in the group at 24h, 1h and when you go live.
4. **Instagram / Facebook DMs:** anyone who came from a DM or story reply gets a reminder DM on Wednesday (within the platforms' messaging window), using the DM playbook.
5. **Go live on Instagram at 7:50 PM ET:** "class starting in 10 minutes, link in bio" catches followers who forgot.
