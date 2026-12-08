# 02 - GHL Integration Audit (Free Class, Wed Dec 9 2026, 8PM ET)

Audit date: Sun Dec 6 2026. Location `REQwBsCwXqc6VaIckc83` (Affiliate Launchpad LLC, timezone America/New_York).
Method: read-only GHL API v2 calls only (GET, plus POST /contacts/search). Nothing was created, changed or sent.
Raw API responses are saved in `/tmp/claude-0/s/229753154381/scratchpad/ghl/` (form.json, survey.json, formsubs.json, surveysubs.json, c/*.json, cv.json, phones.json, emails.json, location.json, convs.json, msgs_owner.json).

Labels: **Verified** means the API response shows it (evidence given). **Unverified** means the API does not expose it or the test could not be run. Check those in the GHL UI.

Third-party registrants are referred to by contact ID only.

---

## 1. BROKEN NOW (blocks launch)

### B1. No automation has ever fired. No registrant has ever received a confirmation, reminder or join link. Verified
- `GET /conversations/search`: 6 conversations in the whole account. Five belong to the snapshot demo contacts. The sixth belongs to the owner's test contact `6wWHjIHEFjLnKWGcRQal`, and its only message (`GET /conversations/Ub8DSZZbhSvKIIkm5C9h/messages`) is a `TYPE_ACTIVITY_APPOINTMENT` from Oct 19. **No SMS or email has ever been sent from this account.**
- The real registrants (`pbmUjD72Zwnpuzv9bjIz`, `owQq7K7zH6sACcHVQ0PM`, `5JcG7zzo8uXFRtjj2IUa`) have no conversation at all.
- Every form and survey contact has `tags: []` (`GET /contacts/{id}`), even though tags `fc-registered`, `fc-survey-done`, `fc-starter-path` and `fc-call-path` exist (tags.json).
- Cause: FC1, FC1b, FC2, FC4 and FC5 are all `status: draft` (workflows.json). Draft workflows do not run.
- **Fix:** build or check FC1 and FC2 against the specs in section 4, test them with a fresh email and phone, then **Publish**. Contacts who signed up before the publish are not enrolled after the fact. Use a bulk "Add to workflow" on contacts with source `Webinar Registration - Nov 18` (or re-trigger by tag) once FC1 is live.

### B2. Everything is still dated Nov 18, Tuesday. Verified
- Form name "Webinar Registration - Nov 18", survey "Seat Setup Survey - Nov 18", funnel "Free Class - Nov 18 Webinar" (forms.json, surveys.json, funnels.json).
- The saved page HTML (`site/home.html`, `youre-in.html`, `sitewide.js`, etc.) still has countdowns set to `Date.UTC(2026,10,19,1,0,0)`, which is **Nov 18 8PM ET**, already in the past. home.html has 7 "Nov 18" strings, 4 "Tuesday" strings and no "Dec 9". A text-swap script replaces "Tuesday" with "Wednesday" on some pages but does not touch the dates or the countdown.
- Unverified: whether the live rendered page shows them. The page audit should confirm. Internal names (form and survey) are cosmetic. The countdown and date text are visitor-facing.
- **Fix:** point every countdown at `Date.UTC(2026,11,10,1,0,0)` (Dec 9 8PM ET = Dec 10 01:00 UTC). Use the existing custom value `{{custom_values.class_time}}` (Wed Dec 9, 8PM ET) in every email and SMS.

### B3. Class confirmation and reminder content does not exist as templates. Partly verified
- `GET /emails/builder` returns only 3 templates: "Final Check-In", "Business Services" and "Marketing Campaign". All have `templateSource: snapshot` and were last updated 2026-10-17. There is no class confirmation or reminder template.
- Unverified: the emails may be written inline inside the FC1 actions (`GET /workflows/{id}` returns 404). Either way, nothing has ever been sent (B1), so no copy has been tested.
- **Fix:** write the FC1 messages from `03-messaging-playbook.md` §2 (structure in section 4 below). Every message must use the `{{custom_values.class_join_link}}` value and the Dec 9 date.

### B4. Survey-path tags and the abandon follow-up depend only on FC2, which is a draft. Verified
- The **page redirects** live in the survey itself (see R1), so leads do reach /starter-kit or /book-call. But the tags `fc-survey-done`, `fc-starter-path` and `fc-call-path`, and any follow-up for people who quit the survey, can only come from FC2. FC2 is a draft, and no contact carries those tags.
- Result today: there is no segmentation for reminders or call follow-up, and the "text the Starter Kit link to anyone who abandons the survey" step from the plan does not exist.

### B5. /book-call books through Calendly, not a GHL calendar. FC4 and FC5 cannot trigger on it. Verified (page code), bridge Unverified
- `site/book-call.custom.html` embeds `https://calendly.com/goatecommgmt/affiliate-launchpad-strategy-call`. The GHL `CALENDAR_URL` variable is `""`.
- GHL calendars (calendars.json): only the snapshot "Schedule an Appointment" (`AS1wRs4tirx6iviozv3r`) and an inactive "Service Booking".
- A GHL "Appointment booked" trigger in FC4 will never fire for Calendly bookings. No Calendly-to-GHL bridge was found (no `call-booked` tag on any contact, no appointment activity apart from the Oct 19 test).
- **Fix (pick one):** (a) In FC4, use an **Inbound Webhook** trigger and add a Calendly webhook (`invitee.created`, `invitee.canceled`) through Zapier, Make or Calendly's webhook pointing at it. Match the contact by email and add tag `call-booked`. Or (b) move booking to a GHL calendar so the native trigger works.

---

## 2. RISKY

### R1. Survey routing exists in the survey's conditional logic, but it has not been proven live. Config verified, live behaviour Unverified
`GET /surveys/JWiNQOWyz1Uskp0LSwpV` -> `formData.form.conditionalLogic`:
| Rule | Condition (field `investment_ready`) | Outcome |
|---|---|---|
| 1 | "Under $1,000" OR "$1,000 to $2,000" | redirectToUrl `https://class.affiliate-launchpad.com/starter-kit` |
| 2 | "$2,000 to $5,000" OR "$5,000 or more" | redirectToUrl `https://class.affiliate-launchpad.com/book-call` |

- `investment_ready` matches the `hiddenFieldQueryKey` of the investment question (field id `k1L3L4aJWaelziHPoQ94`). The option strings match exactly.
- Fallback: `formAction.actionType: "2"` (show thank-you message), `redirectUrl: ""`. If the logic fails to match (for example, if the builder expects the field id instead of the query key, or an option is renamed), the lead sees a dead-end "We appreciate your feedback!" box inside the iframe, with no path to /youre-in.
- The redirect happens inside an iframe on /seat-setup. GHL's `form_embed.js` is loaded, which normally handles top-level redirects. Unverified.
- **Fix:** replace both rules with the `04-forms-optimization.md` §2 routing (/book-call only for $2,000+ **and** not "Just exploring for now"; everything else → /starter-kit) and set the survey's default redirect to `/starter-kit` as the safety net. Then run live tests on the real domain (one "$1,000 to $2,000", one "$2,000 to $5,000" + "Right away", one "$2,000 to $5,000" + "Just exploring for now") and confirm the whole tab lands on the right page.

Path map (after the 04 routing change):
- Under $2,000, or "Just exploring for now" at any budget -> `/starter-kit` ($27, Whop `plan_xBabn0RvYtEAY`) -> buy, or decline -> `/prompt-pack` ($17, Whop `plan_y9xgSWk4oQoWo`) -> `/youre-in`. Buyers reach `/youre-in` through the Whop post-checkout redirect (`01-pages-audit.md` C6, §5.4); the old in-page redirect was dead code.
- $2,000-$5,000 / $5,000+ and not "Just exploring" -> `/book-call` (`paste/15`: Calendly opens immediately, no second gate) -> `/call-confirmed`.

### R2. No source capture for the 30 accounts. Verified (none captured so far), capability Unverified
- The registration form has **no hidden fields and no UTM fields** (fields: first_name, phone, email, terms_and_conditions, submit, footer text).
- All 29 form submissions and 30 survey submissions have `eventData.url_params: null`. Every contact's `attributionSource` and `lastAttributionSource` show `utmSource/utmMedium/utmContent: null` and `sessionSource` "Direct traffic" or "Referral" (referrer `api.leadconnectorhq.com`, the iframe).
- No test has ever been run with UTMs, so it is not proven that GHL's iframe embed passes the parent page's UTMs into contact attribution.
- The custom field `Lead Source` (`contact.lead_source`, options Instagram/TikTok/Facebook/Paid Ads/Referral/Partner) is **not on the form** and cannot hold 30 account IDs. There is also no X, Threads or YouTube option.
- **Fix (before traffic):**
  1. Create a TEXT custom field `Source Account` (key e.g. `contact.source_account`) and optionally `Source Platform`.
  2. Add the four **Hidden** fields from `04-forms-optimization.md` §1 step 7 (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`); map `utm_content` (account id, e.g. `ig4`) to `Source Account` and `utm_source` (platform) to `Source Platform`.
  3. Tracked link format: `https://class.affiliate-launchpad.com/?utm_source=instagram&utm_medium=social&utm_campaign=dec9&utm_content=ig4` (all 30 links, plus `&utm_term=dm` variants, in `07-tracked-links.md`).
  4. Submit once yourself with that URL. Confirm the hidden field is filled on the contact **and** `attributionSource.utmContent = ig4`. If the iframe does not receive the parent query string, add a small script on the page that appends `location.search` to the iframe `src`.
  5. Add the same hidden fields to the survey so they carry through.

### R3. Contact dedupe merges different people who share an email or phone. Verified
- Location settings: `allowDuplicateContact: false`, `contactUniqueIdentifiers: ["email","phone"]`.
- Proof: test submissions using emails goatecommgmt@, bestgoat3mgmt@, karl@affiliate-launchpad.com and nobodeylee897@ (typo) all landed on contact `6wWHjIHEFjLnKWGcRQal` because they share phone [owner personal phone]. A submission with email nobodylee897@ and phone [lead phone redacted] also merged into it, while that phone belongs to contact `kes2KhyMqopsFDIc4FNC`.
- Risk at 1000+ signups: couples or families sharing a phone overwrite each other's email and name. It also means **testing with a reused phone or email updates an old contact.** Use a never-used email and phone for each test, or the "Contact created" trigger will not fire.

### R4. SMS consent: checkbox not required; A2P status unknown. Mixed
- Form T&C field `required: false` (Verified). Wording (Verified, form.json): non-marketing: "By checking this box, I consent to receive non-marketing text messages from Affiliate Launchpad LLC about my free class registration, reminders and account updates. Message frequency varies, message & data rates may apply. Text HELP for assistance, reply STOP to opt out." Marketing (second box): "...marketing and promotional messages including special offers, discounts, new product updates among others, from Affiliate Launchpad LLC at the phone number provided..."
- Submission values record which boxes were ticked: 28 of 29 form submissions ticked both, 1 ticked only non-marketing. In the survey, T&C is `required: true` (`04-forms-optimization.md` §2 deletes it from the survey).
- Risk: someone can register without SMS consent, but phone is still required. FC1 must **only text contacts whose consent value is filled**, and must send Starter Kit or Prompt Pack offer texts **only to people who ticked the marketing box**.
- The `preview` property still contains the default placeholder "[BUSINESS NAME] ... [USE_CASE_FROM_CAMPAIGN_DESCRIPTION]". The rendered `placeholder` text is correct. Glance at the live form to confirm.
- A2P 10DLC: **Unverified - not exposed by the API.** Tried `/phone-system/a2p/brand`, `/phone-system/a2p`, `/phone-system/numbers/location/{id}/a2p`, `/locations/{id}/a2p`, `/phone-system/compliance`, `/lc-phone/a2p/brand`. All returned 404 or empty. The number record shows `bundleSid: null` and `addressSid: null` (suggestive, not proof). **Check Settings > Phone System > Trust Center: brand and campaign must be "Approved".** If the campaign is still pending on a number added Nov 11, US carriers will filter or block reminder texts. The registered campaign's use-case description must match the consent text ("free class registration, reminders and account updates").

### R5. Email sending domain and SPF/DKIM/DMARC: Unverified (blocked here)
- `GET /locations/{id}`: `defaultEmailService: ""`. There is no dedicated email service set, so the account almost certainly sends through GHL's shared LC Email domain (msgsndr / leadconnector) rather than a verified affiliate-launchpad.com subdomain. The API has no endpoint for the dedicated sending domain (`/emails/domains` and similar return 404). The from-address will likely be the location email karl@affiliate-launchpad.com.
- DNS: dig and nslookup are not installed. DNS-over-HTTPS (cloudflare-dns.com, dns.google) is blocked by this session's proxy. The sandbox UDP resolver only answers A/CNAME (it returned NXDOMAIN even for google.com TXT and gmail.com MX), so its empty TXT/MX/DMARC answers for affiliate-launchpad.com **prove nothing**. The only usable result: `class.affiliate-launchpad.com` CNAME -> `sites.ludicrous.cloud` (GHL hosting, correct). The apex resolves to 3.33.251.168 / 15.197.225.128.
- **Run these yourself:**
  ```
  dig +short TXT affiliate-launchpad.com          # SPF: expect v=spf1 ... include:mailgun.org (if a GHL dedicated domain) ...
  dig +short TXT _dmarc.affiliate-launchpad.com   # expect v=DMARC1; p=none; rua=mailto:...
  dig +short MX  affiliate-launchpad.com
  ```
  In GHL: Settings > Email Services > Dedicated Domain. Add a subdomain (e.g. `mail.affiliate-launchpad.com`), add the DKIM/SPF/MX records it shows, and wait for "Verified". Sending from `@affiliate-launchpad.com` through the shared domain with no DMARC record, or with DMARC `p=quarantine/reject`, will land in spam or be rejected by Gmail and Yahoo for bulk senders (1000+ registrants is bulk).

### R6. The Whop "other" buyer is a build-time test, not proof of a live mismatch. FC3 plan IDs Unverified
- Contact `5Z4PpHDPXx7ecM5Rm6kK` (marcus@shinetime.example): tag `buyer-whop-other`, attribution `sessionSource: "CRM Workflows", medium: "Manual"`, created 2026-11-08T03:38Z. That is about 3 hours after FC3 was created (2026-11-08T00:48Z) and 2 days before its last edit (2026-11-10T06:31Z, version 9). The `.example` domain marks it as sample or test webhook data, so it took the "else" branch as expected.
- The pages use **two different products, not a mismatch:**
  - `plan_y9xgSWk4oQoWo` = **$17 Prompt Pack** (prompt-pack page, and the sitewide script, which is why it also appears in starter-kit.html).
  - `plan_xBabn0RvYtEAY` = **$27 Starter Kit** (`var PLAN='plan_xBabn0RvYtEAY',PRICE='$27'` in starter-kit code).
- FC3 contents cannot be read (`GET /workflows/{id}` = 404). Open FC3 and confirm the If/Else compares the webhook's plan id to **exactly** these two strings. Also check which payload path it reads: Whop v1 `payment_succeeded` uses `data.plan_id`, newer `payment.succeeded` uses `data.plan.id`. If it reads the wrong path, every real buyer gets `buyer-whop-other`. Spec in section 4.

### R7. Survey partial-contact creation makes orphan contacts. Verified
- Survey `enablePartialContactCreation: true`. Contact `WvIQN7JPmopG9MrssgSX` has no email, no phone and 7 survey answers (source "Seat Setup Survey - Nov 18", opened via link.msgsndr.com widget). At scale this creates unreachable contacts. Partials are, however, the only way to detect survey abandoners, so keep it on and filter on "has email/phone" in workflows.

### R8. Address field: not on the form. Verified
- `formData.form.address` (`required: true`) is a default config object sitting **outside** the `fields` array. The `fields` array has no address field, so it is not shown and does not block submission. No action needed.
- First name is `required: false`. Set it to Required (`04-forms-optimization.md` §1), since every message greets by first name. Use a `{{contact.first_name | default: "there"}}` fallback.

### R9. Workflow clutter. Verified
- 12 snapshot workflows (01-06, 1.-6.) are drafts from Oct 17-18. Keep them unpublished. In particular, "03 Lead Router + Georgia Guard" and "1. New Lead Nurture" would also fire on new contacts if published by mistake.

---

## 3. OK / VERIFIED

| Item | Evidence |
|---|---|
| Form post-submit redirect = `https://class.affiliate-launchpad.com/seat-setup` | form.json `formAction.actionType "1"`, `redirectUrl` as stated. (The unused `thankyouText` contains a stale preview URL; harmless while actionType=1.) |
| Form fields | first_name (optional), phone (required), email (required), T&C (optional), submit "Save My Free Seat ->", footer links to /privacy-policy and /terms |
| Form is embedded on the live home page | `site/home.custom.html` iframe `widget/form/c2Z9ioWYwUeLmnvK75ZS` + `form_embed.js`; recent submissions come from `https://class.affiliate-launchpad.com/` |
| Survey: 7 questions, all required, all map to custom fields (as found; `04-forms-optimization.md` §2 cuts it to 5 taps) | see table below |
| Survey embedded on /seat-setup | `site/seat-setup.custom.html` iframe `widget/survey/JWiNQOWyz1Uskp0LSwpV` |
| Survey answers write to contact custom fields | e.g. contact `6wWHjIHEFjLnKWGcRQal` has all 7 values; same for registrants |
| FC3 Whop Purchase is published | workflows.json `status: published`, v9 |
| Custom value Class Join Link = `https://class.affiliate-launchpad.com/live` | `GET /locations/{id}/customValues` (`{{custom_values.class_join_link}}`) |
| Phone +18156830681 | `GET /phone-system/numbers/location/{id}`: friendlyName "Karl's number", SMS/MMS/voice, local, `isDefaultNumber: true`, origin twilio (LC Phone), added 2026-11-11T02:45Z, account `active` |
| Funnel steps | /free-class, /seat-setup, /starter-kit, /prompt-pack, /youre-in, /book-call, /call-confirmed, /privacy-policy, /terms (funnels.json) |
| Location timezone | America/New_York (workflow waits in ET will be correct) |
| No scheduled email campaigns | `GET /emails/schedule` -> empty |

Survey questions (`GET /surveys/JWiNQOWyz1Uskp0LSwpV`, one per slide; the last slide also has phone, email and T&C, all required):
| # | Question | Query key / field id | Options |
|---|---|---|---|
| 1 | What best describes you right now? | current_situation / tav2qAnZyTJu6nVduLDg | Working a full-time or part-time job; Self-employed / business owner; Student; Between jobs / need income fast; Retired, looking for extra income |
| 2 | Have you made money online before? | online_experience / CPIWlN2R4Fn4OFFWIPQa | No, I'm brand new; I tried, but made little or nothing; Yes, a little side income; Yes, I earn consistently and want to scale |
| 3 | How much time can you give this each day? | daily_time / boXBHZiFJZTnbMWeH97o | Less than 1 hour; 1 to 2 hours; 3 to 4 hours; I can go all in, full-time |
| 4 | What would you like this to pay you each month within 6 months? | income_goal / Ysc79V466KNY4b4iu0TS | $500 to $1,000; $1,000 to $3,000; $3,000 to $10,000; $10,000 or more |
| 5 | Where are you located? | location_region / qtZWgSeEI4JA5ox88wHd | United States; Canada; United Kingdom or Australia; Somewhere else |
| 6 | If this is a fit, how much are you ready to invest in yourself to get started? | **investment_ready** / k1L3L4aJWaelziHPoQ94 | Under $1,000; $1,000 to $2,000; $2,000 to $5,000; $5,000 or more |
| 7 | When do you want to get started? | start_timeline / nluvIxMzPIIC6h2Wc8gs | Right away, I'm ready now; In the next 30 days; Just exploring for now |

### Owner test trace ([owner test email] = contact `6wWHjIHEFjLnKWGcRQal`). Verified
- Created 2026-10-19 by a booking on the snapshot calendar. `source: "Schedule an Appointment"`, first attribution = booking widget. That first-touch never changes, so this contact is a poor attribution test.
- 10 registration-form and 12 survey submissions are linked to it (Nov 7 to Dec 2), using several emails merged by phone (R3). Latest: form 2026-12-02 22:58Z from `https://class.affiliate-launchpad.com/`, survey 23:01Z from `/seat-setup`, investment "$1,000 to $2,000".
- **Tags: none. Custom fields: the 7 survey answers only. UTMs: all null.** Last attribution: "Referral" from api.leadconnectorhq.com (the iframe).
- **What this proves:** the form and survey work and write data. The redirect form -> /seat-setup works (the survey submission URL is /seat-setup three minutes later). **No tag-applying automation fired (FC1, FC2), and no message was sent (B1).** The Starter Kit redirect is consistent with the timing but not directly logged.

### Other contacts. Verified
- Real or friend registrants `pbmUjD72Zwnpuzv9bjIz`, `owQq7K7zH6sACcHVQ0PM` (answered $5,000+, should be call path) and `5JcG7zzo8uXFRtjj2IUa`: survey done, no tags, no messages. `owQq7K7zH6sACcHVQ0PM` is a hot lead who was never followed up.
- `kes2KhyMqopsFDIc4FNC`: owner's second test contact (karl@bestgoat3llc.com), no tags.
- `5Z4PpHDPXx7ecM5Rm6kK`: Whop test, see R6.
- 5 snapshot demo contacts (example.com etc., tags follow-up / high priority / warm lead). Delete or ignore them, and exclude them from any bulk action.

---

## 4. WORKFLOW SPECS (build or verify in the GHL UI, then Publish)

Conventions: all times are ET (location timezone). Class = **Wed Dec 9 2026 8:00 PM ET**. Join link = `{{custom_values.class_join_link}}`. Use the existing custom value `class_time` (Wed Dec 9, 8PM ET) rather than typing dates. **Message copy and send times come from `03-messaging-playbook.md` (it wins on copy and timing); the steps below only show the structure.** "SMS consent" means a condition on the contact: `Terms and Conditions` / consent value **is not empty** (or use GHL's DND = off for SMS). Marketing SMS also requires the value to contain "marketing and promotional".

### FC1 - Free Class Registration + Show-Up
- **Trigger:** Form Submitted. Filter: form id `c2Z9ioWYwUeLmnvK75ZS` (currently named "Webinar Registration - Nov 18"; `04-forms-optimization.md` renames it "Webinar Registration - Weekly Class", so select it by the form itself, not by the old name).
- **Settings:** Allow re-entry **off** (stops duplicates when people resubmit). Stop on response: off.
- **Actions** (copy and times: `03-messaging-playbook.md` §1 master timing table and §2):
  1. Add Tag `fc-registered`.
  2. (Optional) Update field `Source Account` from hidden field. This happens automatically if the hidden field is mapped to the custom field (R2).
  3. Confirmation email FC1-01 (join link, `{{custom_values.calendar_link}}`, `{{custom_values.survey_link}}`).
  4. If/Else "SMS consent". Yes: confirmation SMS FC1-02 (YES prompt, STOP/HELP).
  5. **Wait until** (use "Wait > Event/Date: specific date"; if past, skip to the next step): Mon Dec 7 11:00 AM email FC1-04; Tue Dec 8 11:00 AM email FC1-05; **Tue Dec 8 7:00 PM** SMS FC1-06 and **8:00 PM** email FC1-07 ("tomorrow").
  6. **Wed Dec 9:** 9:00 AM email FC1-08, 12:00 PM SMS FC1-09, 5:00 PM email FC1-10, **7:00 PM** SMS + email FC1-11/12 ("1 hour").
  7. **Wait until Wed Dec 9 7:45 PM ET.** SMS FC1-13 ("15 min").
  8. **Wait until Wed Dec 9 8:00 PM ET.** SMS + email FC1-14/15 ("We're live"). **8:10 PM:** SMS + email FC1-16/17, only if not tagged `clicked-live`.
  9. **Wait until Wed Dec 9 9:30 PM ET.** If/Else: has tag `clicked-live` OR `attended-live` (from GHL trigger links and the Zoom participants report)? No: tag `fc-no-show` and run the NO-SHOW / REPLAY workflow (03 §3: replay email NS-01 within 1 hour of class end, then Thu Dec 10 11:00 AM SMS / 12:00 PM email, Fri Dec 11 3:00 PM email / 4:00 PM SMS; replay closes Fri Dec 11 10:00 PM ET, 48 h window). Yes: attendee POST-CLASS workflow (03 §3).
  - Important: use absolute "wait until date" steps, not "wait 24 hours". A relative wait from the signup time would send "tomorrow" messages on the wrong day. Someone registering on Dec 9 at 7:30 PM should fall straight through to the 15-min and live messages (03 FC1b late-registration rules).
- Each step must skip anyone with DND on. GHL does this automatically for SMS when DND is set.

### FC1b - Weekly Class Reminders (every Wed 8PM ET)
- For later weeks. After Dec 9, either duplicate FC1 with the next date or make the waits key off a custom date field `next_class_date` that FC1 sets. Leave it as a draft for the Dec 9 launch to avoid double reminders with FC1. **Do not publish both FC1 and FC1b with overlapping Dec 9 reminders.**

### FC2 - Survey Routing (tags only; redirects are in the survey)
- **Trigger A:** Survey Submitted. Filter: survey id `JWiNQOWyz1Uskp0LSwpV` (currently "Seat Setup Survey - Nov 18"; 04 renames it "Seat Setup Survey - Weekly Class").
  1. Add Tag `fc-survey-done`.
  2. If/Else, mirroring the `04-forms-optimization.md` §2 routing:
     - investment ("If this is a fit, how much are you ready to invest...", `k1L3L4aJWaelziHPoQ94`) is "$2,000 to $5,000" OR "$5,000 or more" **AND** start timeline (`nluvIxMzPIIC6h2Wc8gs`) is **not** "Just exploring for now": Add Tag `fc-call-path`, internal notification to Karl (SMS/email: name, phone, answers). Then **wait 1 hour**: if no tag `call-booked`, book-call nudge BC-01 (SMS, marketing consent, 11AM–7PM ET window) + BC-02 (email) from `03-messaging-playbook.md` §4. Then stop.
     - everything else: Add Tag `fc-starter-path`.
  3. (Optional) Remove tag from the opposite path, in case someone resubmits.
- **Survey-abandon follow-up** (trigger B, same workflow or a separate "FC2b"; copy in 03 §4):
  - Trigger: Tag Added `fc-registered` (or Form Submitted, registration form).
  - Wait **30 minutes**.
  - If/Else: contact has tag `fc-survey-done`? Yes: end. No: tag `survey-abandoned`; SMS FC2-01 (transactional consent; plain seat-setup nudge, no offer) + email FC2-02.
  - Next day 11:00 AM ET, if still no `fc-survey-done`: SMS FC2-03 (marketing consent only; seat-setup link plus the $27 Starter Kit link). End.
  - Needs FC2 trigger A to be published first, otherwise everyone looks like an abandoner.

### FC3 - Whop Purchase (published; verify)
- **Trigger:** Inbound Webhook (URL pasted into Whop > Developer > Webhooks, event payment succeeded / membership went valid).
- **Actions:**
  1. Create/Update Contact: email = `{{inboundWebhookRequest.data.user.email}}` (or the path in your sample payload), name if present. Match on email. Note that a buyer using a different email than at registration becomes a new contact (R3).
  2. If/Else on plan id. Field: `data.plan_id` (v1) or `data.plan.id` (v2). **Re-capture a real sample payload and pick the path that exists.**
     - equals `plan_xBabn0RvYtEAY` ($27): Add Tag `bought-starter-kit`. Email "Your Starter Kit access". Remove from FC2b abandon flow.
     - equals `plan_y9xgSWk4oQoWo` ($17): Add Tag `bought-prompt-pack`. Email "Your Prompt Pack".
     - else: Add Tag `buyer-whop-other`. Internal notification to Karl with the raw plan id (so mismatches are visible at once).
  3. Optional: Update field "Last Purchase Date" and a value field for the database pull.
- **Test:** buy each product once (or use Whop's test mode), then confirm the right tag appears and that `buyer-whop-other` is **not** applied.

### FC4 - Strategy Call Booked (needs a Calendly bridge, see B5)
- **Trigger:** Inbound Webhook from Calendly `invitee.created` (through Zapier, Make or direct). If you move to a GHL calendar instead: Appointment Status = booked, calendar = the strategy call calendar.
- Actions: find/update contact by email. Add Tag `call-booked`. Remove from the FC2 "book a call" nudges. Update field `Next Step Date` = event start. Email + SMS (consent) confirmation. Reminders: Calendly Workflows already send SMS + email at 24 h and 1 h plus a 10-min email (`04-forms-optimization.md` §4), so don't add GHL reminders on top unless you turn those off. Notify Karl.

### FC5 - Call No-Show Rescue
- **Trigger:** Tag Added `call-no-show`, set manually after the call or from Calendly `invitee_no_show` through the bridge, or field `Call Outcome` = "No-show".
- Actions: Add Tag `no-show-1`. Wait 15 min, SMS (consent) "Missed you, here's a link to rebook: /book-call". Wait 1 day, email + SMS. Add Tag `no-show-2`. Wait 2 days, final email. End when `call-booked` is added again (goal step).

### Pre-publish test checklist (with a never-used email and phone)
1. Open `https://class.affiliate-launchpad.com/?utm_source=instagram&utm_medium=social&utm_campaign=dec9&utm_content=ig4`, register with both boxes ticked. Expect: lands on /seat-setup. Contact has `fc-registered`, `Source Account=ig4`, `attributionSource.utmContent=ig4`. Confirmation email and SMS arrive (check spam placement).
2. Survey "$1,000 to $2,000": whole tab goes to /starter-kit. `fc-survey-done` + `fc-starter-path` applied.
3. A second new contact answers "$5,000 or more" + "Right away, I'm ready now": goes to /book-call, gets `fc-call-path`, Karl is notified. Book on Calendly: `call-booked` applied. A third answers "$5,000 or more" + "Just exploring for now": goes to /starter-kit and gets `fc-starter-path`.
4. Another new contact registers and does not do the survey: `survey-abandoned` tag and abandon SMS FC2-01 arrive after 30 min.
5. Whop test purchase of each plan: correct buyer tag.
6. Confirm A2P campaign "Approved" and email domain verified before sending to 1000+ contacts.
