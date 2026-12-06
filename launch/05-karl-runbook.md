# 05 · Karl's GHL runbook (Sun Dec 6 → class Wed Dec 9, 8PM ET)

**What this is:** every click left for you in GHL, in risk order. Work top to bottom and tick each box.
**What's already done (skip):** Calendly call is back on. Zoom Webinars 500 is verified. All custom values and tags listed in the brief exist.

**Honest time budget**
- The specs add up to more than 40 minutes:
  - Before you start + Blocks A–G + Block I + the re-invite: about **75 minutes**.
  - Block H: about **30 minutes**. It isn't needed until **Wed 10:15 PM ET**, so it can be a second sitting any time before Wed 5 PM.
- **If you only have 40 minutes tonight:** do *Before you start*, **A0–A3** (wait test, consent, FC1, survey tags) and **D1** (sitewide code). These stop the two biggest leaks: nobody gets reminders, and the site shows the wrong date.
  - Finish B, C, D2, E, F and G tomorrow morning.
  - Do I and the re-invite before Monday 10 AM, so the 29 re-invites still get the Monday 11 AM email.

**Conventions**
- `→` means click this next.
- `"Text in quotes"` is a button or field label.
- Where GHL's label may differ by account version, the alternative is in brackets: *(label may read X or Y)*.
- **Paste files** are in `launch/paste/` in this repo. Open each one in a text editor, press Cmd+A then Cmd+C, and paste into GHL.
- **Message copy** (every SMS and email) is in the **Copy deck** at the bottom of this file, by ID (e.g. `FC1-02`). Paste it exactly.
  - Keep merge fields like `{{contact.first_name}}` as written.
  - Every email ends with the **standard footer** (Copy deck, item 0).
- All times are **ET**. Your location timezone is America/New_York.

---

## Decisions (answer once; defaults are pre-filled)

| # | Decision | Recommended default | Where it matters |
|---|---|---|---|
| D1 | Is there a class on **Wed Dec 16**? | **Yes, keep it weekly.** Leave `SKIP=[]` in paste/01, so pages roll to Dec 16 after 9:30 PM Wed. On Thu you duplicate FC1 for Dec 16 (see "After Wednesday"). **If no:** change `SKIP=[]` to `SKIP=['2026-12-16']` and pause traffic Thursday. | D1 |
| D2 | GHL Trigger Links to tag `clicked-live`? | **Skip for this class.** Trigger links likely route clicks through a GHL tracking domain (unverified), the playbook bans link shorteners in SMS, and editing a dozen emails adds time. **What this costs:** Zoom's report only has emails for signed-in attendees, so many real attendees can't be tagged `attended-live`. To keep that safe, the post-class split works like this: tagged attendees get the attendee track (PC), and everyone else gets the replay track. Its first email (NS-01) is written to suit both groups and carries the community link and bonus. The "+10 min" message goes to everyone; the copy works for people already in the room. | A2, H1 |
| D3 | Florida and Maryland quiet hours (8 PM local cap) for the **8:00 and 8:10 PM** texts | **Email-only for FL/MD numbers.** It costs one tag workflow (A1b). Oklahoma is on Central time (8 PM ET = 7 PM there), so it needs nothing. The 7:45 PM text is before 8 PM everywhere. Not legal advice. | A1, A2 |
| D4 | Calendly → GHL bridge (FC4), so `call-booked` gets set automatically | **Defer.** Until it exists, when Calendly emails you a new booking, open that contact in GHL and add tag `call-booked` (10 seconds). That stops the call-nudge text. | A5 |
| D5 | **Skool join URL** for the `/join` redirect | **No default. Have it ready.** If you don't have it tonight, skip E2 and do it before Wed 8 PM. The replay page and post-class emails point to `/join`. | E2 |
| D6 | Starter Kit + Prompt Pack delivery for class-bonus buyers (BW-01) | Paste the two Whop access links if you have them. **Otherwise** the copy deck line says access arrives within 24 hours, and you grant both in Whop by hand. | H4 |
| D8 | Copy placeholders in the playbook | **Already filled in the copy deck. Glance and veto if wrong:** the agenda bullets are kept as written; the class runs "about 90 minutes"; the strategy call is called **free** (matching the replay page); the post-class recap and FAQ are kept generic; NS-01 lists sections instead of timestamps. | Copy deck |
| D7 | Old draft workflows FC1, FC1b, FC2, FC4, FC5 | **Don't edit them.** Rename each to start with `OLD -` and leave it in Draft. Build fresh ones, so nothing unknown sends. Also leave all 12 snapshot workflows (01–06, 1.–6.) in Draft. | A |

---

## Before you start (5 min)

- [ ] Laptop with GHL open, this repo's `launch/paste/` folder open in a text editor, and your phone nearby.
- [ ] **A2P check (1 min).** Settings → "Phone Numbers" → "Trust Center" *(label may read "A2P 10DLC" or "Phone System → Trust Center")*. Brand **and** campaign must say **Approved**.
  - If either is pending or rejected: still do everything below, because email carries every message. Expect texts to be filtered until it's approved, and tell me the status.
- [ ] **Email domain check (1 min).** Settings → "Email Services" → "Dedicated Domain" *(label may read "Sending Domains")*. Is a domain such as `mail.affiliate-launchpad.com` marked **Verified**?
  - If not: keep going tonight (GHL's shared domain still sends). Add the dedicated domain this week, before you pass about 1,000 contacts. Bulk mail without a verified domain lands in spam.
- [ ] **Where SMS consent lives (1 min).** Sites → "Forms" → "Submissions" tab → pick form **Webinar Registration - Nov 18** → open the newest submission.
  - Note how the two consent boxes show up (one field with both texts, or two separate values).
  - You use this in A1 step 3. You also use it for the re-invite.
- [ ] **Create 3 tags (1 min).** Settings → "Tags" → "+ New Tag" (or "Add Tag"). Create:
  - `sms-ok` (they ticked the non-marketing box)
  - `sms-mkt-ok` (they ticked the marketing box)
  - `quiet-8pm` (Florida or Maryland number, per D3)
- [ ] **Rename old drafts (1 min).** Automation → "Workflows". For each draft named FC1, FC1b, FC2, FC4, FC5: click ⋮ → "Rename" → add `OLD - ` in front. Leave them in **Draft**. Don't touch "FC3 Whop Purchase" (it's published).

---

## BLOCK A · Workflows that must be live tonight (≈35 min)

**How to build any workflow:**
- Automation → "Workflows" → "+ Create Workflow" → "Start from Scratch".
- Click the name at the top-left to rename it.
- "Add New Trigger" sets the trigger. The **+** between steps adds an action.
- "Save" (top right). Then flip the toggle from **Draft** to **Publish** and "Save" again.

**How to set each fixed-time Wait step** (you'll do this about 12 times):
- **+** → "Wait".
- "Wait for" → **"Specific Date/Time"** *(label may read "Specific date and time" or "Date/Time")*.
- Pick the date and time. If there's a timezone choice, pick the **account/location timezone (ET)**, not the contact's.
- "If this date has already passed" *(label may read "If time has passed")* → **"Skip all outbound communication actions till next wait"**.
  - This setting makes late registrants skip reminders that are already in the past, so they don't get a backlog of them.
  - **If that option isn't offered:** pick **"Go to specific step"** and choose the *next* Wait step down the workflow. The effect is the same.
  - If neither option exists, stop and tell me before you publish.

### A0 · 2-minute test of the Wait setting (do this first; everything below depends on it)
I couldn't open GHL's help center from here, so this skip-if-passed behaviour comes from search results, not from GHL's own documentation. Prove it before building:
1. - [ ] Create a workflow named `TEST - wait skip`. Don't add a trigger.
2. - [ ] Add an "If/Else" with a branch named **"Sunday"**: "Current Day of Week" *(often under a "Date/Time" condition group; label may read "Day of the week")* **is Sunday** (use today's weekday if you're doing this on another day).
3. - [ ] Under "Sunday", add these in order:
   - Wait → Specific Date/Time **yesterday, 9:00 AM** → "If this date has already passed" → "Skip all outbound communication actions till next wait"
   - Send SMS to yourself: `TEST A`
   - Wait → "Time Delay" **1 minute**
   - Send SMS: `TEST B`
4. - [ ] Save → Publish. Then Contacts → open your own contact → "Add to Workflow" (the automation section on the contact page) → `TEST - wait skip`.
5. - [ ] Read the result:
   - **Only `TEST B` arrives:** skipping works, and the day condition evaluates in ET.
   - **`TEST A` arrives:** in every fixed-time Wait below, choose "Go to specific step" (the next Wait) instead.
   - **Nothing arrives:** the day condition failed. Stop and tell me.
6. - [ ] Set the test workflow back to Draft.

**Every email step:**
- **+** → "Send Email".
- From name: `Affiliate Launchpad`. From email: leave the default (karl@affiliate-launchpad.com).
- Paste the Subject, Preview text *(label may read "Preheader")* and Body from the copy deck. Then paste the **standard footer** (item 0).
- For the unsubscribe link in the footer: in the editor, click the merge-field / `{}` "Custom Values" picker, search "unsubscribe" and insert what it offers.
  - If nothing appears, delete that footer line. GHL may add its own unsubscribe footer to workflow emails (unverified). Block I step 3 checks this, and **no unsubscribe link in the test email means stop before the re-invite.**

**Every SMS step:**
- **+** → "Send SMS" → paste the text.
- Type merge fields exactly as shown, or insert them from the `{}` picker.
- No emojis. No other links.

### A1 · Workflow "FC0 - Consent tags" (3 min)
1. - [ ] Create the workflow and name it `FC0 - Consent tags`.
2. - [ ] Trigger: "Form Submitted". Add filter: Form **is** "Webinar Registration - Nov 18".
3. - [ ] **+** → "If/Else". Name the branch **"Non-marketing OK"**. Condition: the consent field you found in *Before you start* *(label may read "Terms and Conditions", "Consent" or "T&C", usually under the form or contact field list)* → is checked / contains `non-marketing`.
   - Under **"Non-marketing OK"**: **+** → "Add Contact Tag" → `sms-ok`.
   - Under **"None"**: **+** → "DND" *(label may read "Set Contact DND", "Enable DND" or "Update DND")* → turn DND **on** for **SMS** only.
     - That makes every later Send SMS skip this person automatically.
     - **If you can't find a DND action:** leave "None" empty. Then before Wed, filter contacts *without* `sms-ok` and set DND → SMS on each from the contact page.
4. - [ ] Under "Non-marketing OK", after the tag step: **+** → "If/Else". Name the branch **"Marketing OK"**. Condition: the consent value contains `marketing and promotional`.
   - Under it: "Add Contact Tag" → `sms-mkt-ok`.
   - **If GHL shows only one combined consent condition** (it can't tell the two boxes apart): skip this step. Marketing texts then go to nobody, which is the safe default, and those messages go out by email only.
5. - [ ] "Save" → **Publish** → "Save".

### A1b · Workflow "FC0q - FL/MD quiet tag" (2 min; skip if you overrode D3)
1. - [ ] Create `FC0q - FL/MD quiet tag`. Trigger: "Form Submitted". Filter: Form **is** "Webinar Registration - Nov 18".
2. - [ ] "If/Else" with branch **"FL/MD"**. Condition: "Phone" → "starts with" *(label may read "contains")*.
   - Add one OR condition per area code. Enter each as `+1` plus the code (for example `+1305`):
     - **Florida:** 239, 305, 321, 324, 352, 386, 407, 448, 561, 645, 656, 689, 727, 728, 754, 772, 786, 813, 850, 863, 904, 941, 954
     - **Maryland:** 227, 240, 301, 410, 443, 667
   - Under "FL/MD": "Add Contact Tag" → `quiet-8pm`.
3. - [ ] Save → Publish → Save.

### A2 · Workflow "FC1 - Dec 9 Show-Up" (15 min)
1. - [ ] Create the workflow and name it `FC1 - Dec 9 Show-Up`.
   - Click "Settings" (top tab) → **"Allow Re-entry": OFF** → "Save".
2. - [ ] Trigger: "Form Submitted". Filter: Form **is** "Webinar Registration - Nov 18".
3. - [ ] Action 1: "Add Contact Tag" → `fc-registered`.
4. - [ ] Action 2: "Wait" → "Time Delay" → **1 minute**. This lets FC0 apply the consent tags and DND first.
5. - [ ] Action 3: "If/Else" (the day router) with two named branches:
   - **"Wednesday"**: condition "Current Day of Week" *(often under a "Date/Time" condition group; label may read "Day of the week" or "Current Date → Day")* **is Wednesday**.
   - **"Thu-Sat"**: Current Day of Week **is** Thursday OR Friday OR Saturday.
   - **"None"**: everyone else (Sun–Tue). This is the main path.
6. - [ ] **Main path (under "None")**. Add these in exact order:
   - [ ] Send Email **FC1-01**
   - [ ] Send SMS **FC1-02**
   - [ ] Wait → Specific Date/Time **Mon Dec 7 2026, 11:00 AM** → Send Email **FC1-04**
   - [ ] Wait **Tue Dec 8, 11:00 AM** → Send Email **FC1-05**
   - [ ] Wait **Tue Dec 8, 7:00 PM** → Send SMS **FC1-06**
   - [ ] Wait **Tue Dec 8, 8:00 PM** → Send Email **FC1-07**
   - [ ] Wait **Wed Dec 9, 9:00 AM** → Send Email **FC1-08**
   - [ ] Wait **Wed Dec 9, 12:00 PM** → Send SMS **FC1-09**. Rename this Wait step to `WAIT WED NOON` (click the step title); you'll jump to it later.
   - [ ] Wait **Wed Dec 9, 5:00 PM** → Send Email **FC1-10**
   - [ ] Wait **Wed Dec 9, 7:00 PM** → Send SMS **FC1-11** → Send Email **FC1-12**
   - [ ] Wait **Wed Dec 9, 7:45 PM** → Send SMS **FC1-13**. Rename this Wait to `WAIT 7:45`.
   - [ ] Wait **Wed Dec 9, 8:00 PM** → Send Email **FC1-15** → "If/Else" with branch **"Quiet"**: Contact Tag **includes** `quiet-8pm`.
     - Under **"None"**: Send SMS **FC1-14** → Wait **Wed Dec 9, 8:10 PM** (rename it `WAIT 8:10`) → Send Email **FC1-17** → "If/Else" with branch **"Quiet"** (tag includes `quiet-8pm`). Under its "None": Send SMS **FC1-16**.
     - Under the first **"Quiet"** branch: "Go To" *(label may read "Go to step")* → `WAIT 8:10`.
   - Optional to save 3 minutes: drop FC1-04, FC1-05 and FC1-10 (the value emails). The reminders matter more.
7. - [ ] **"Wednesday" branch** (late registrants). Add an "If/Else" with three named branches plus None:
   - **"Before 7PM"**: "Current Hour" *(label may read "Current Time → Hour")* **is before** 19 (7 PM).
     - Actions: Send Email **FC1b-01** → Send SMS **FC1b-02** → "Go To" → `WAIT WED NOON`.
     - Steps whose time has passed get skipped, so a 3 PM registrant picks up at 5 PM.
   - **"7PM hour"**: Current Hour **is** 19.
     - Actions: Send SMS **FC1b-03** → Send Email **FC1b-01** → "Go To" → `WAIT 7:45`.
   - **"8PM hour"**: Current Hour **is** 20.
     - Actions: Send SMS **FC1b-04** → Send Email **FC1b-04 email**. Nothing else for now (H1 adds the post-class hook).
   - **"None"** (9 PM or later): Send Email **FC1b-05**. Nothing else for now (H1 adds the replay hook).
   - **If "Go To" doesn't exist in your builder:** copy the main-path steps from that point into the branch (Wait steps and messages in the same order). It's slower but works.
8. - [ ] **"Thu-Sat" branch:** leave it empty for now. H1 fills it in. These are people registering after class.
9. - [ ] "Save" → **Publish** → "Save".

### A3 · Workflow "FC2 - Survey tags" (3 min)
1. - [ ] Create `FC2 - Survey tags`. Trigger: "Survey Submitted". Filter: Survey **is** "Seat Setup Survey - Nov 18".
2. - [ ] "Add Contact Tag" → `fc-survey-done`. Then "Remove Contact Tag" → `survey-abandoned`.
3. - [ ] "If/Else" with two branches plus None. The question is *"If this is a fit, how much are you ready to invest in yourself to get started?"* (call it Investment). The other is *"When do you want to get started?"* (call it Start).
   - **"Call 2-5K"**: Investment **is** `$2,000 to $5,000` **AND** Start **is not** `Just exploring for now` → "Add Contact Tag" `fc-call-path`.
   - **"Call 5K+"**: Investment **is** `$5,000 or more` **AND** Start **is not** `Just exploring for now` → "Add Contact Tag" `fc-call-path`.
   - **"None"** → "Add Contact Tag" `fc-starter-path`.
   - If "is not" isn't offered, use Start **is any of** `Right away, I'm ready now`, `In the next 30 days`.
4. - [ ] Save → Publish → Save.

### A4 · Workflow "FC2b - Survey abandon" (4 min)
1. - [ ] Create `FC2b - Survey abandon`. Trigger: "Contact Tag" → tag **added** → `fc-registered`.
2. - [ ] "If/Else" with two branches. Add nothing under either; the contact ends there.
   - **"Wed evening"**: Current Day of Week is Wednesday **AND** Current Hour is after 17.
   - **"After class"**: Current Day of Week is Thursday, Friday or Saturday.
3. - [ ] Under **"None"**:
   - [ ] Wait → "Time Delay" **30 minutes**.
   - [ ] "If/Else" with branch **"Done"**: Contact Tag includes `fc-survey-done` (nothing under it). Under its **"None"**:
     - [ ] "Add Contact Tag" `survey-abandoned`
     - [ ] Send Email **FC2-02**
     - [ ] Wait → "Time Delay" 1 minute with **"Advanced Window"** *(label may read "Resume between hours")*: between **11:00 AM and 8:00 PM**, all days. This holds night-time texts until 11 AM.
     - [ ] Send SMS **FC2-01**
     - [ ] Wait → "Time Delay" **1 day**, Advanced Window **11:00 AM–7:00 PM**.
     - [ ] "If/Else" with branches **"Done"** (tag includes `fc-survey-done`) and **"Too late"** (Current Day of Week is Wednesday, Thursday, Friday or Saturday). Nothing under either. Under **"None"**: another "If/Else" with branch **"Mkt OK"** (tag includes `sms-mkt-ok`) → Send SMS **FC2-03**.
4. - [ ] Save → Publish → Save.

### A5 · Workflow "FC2c - Call path follow-up" (3 min)
1. - [ ] Create `FC2c - Call path follow-up`. Trigger: "Contact Tag" → added → `fc-call-path`.
2. - [ ] "Internal Notification" *(label may read "Send Internal Notification")* → type **SMS** → to **you**. Message:
   `HOT LEAD $2K+: {{contact.first_name}} {{contact.last_name}} {{contact.phone}} {{contact.email}} - sent to /book-call`
   - Add a second Internal Notification of type **Email** with the same text if you want it in your inbox too.
3. - [ ] Wait → "Time Delay" **1 hour**, Advanced Window **11:00 AM–7:00 PM**.
4. - [ ] "If/Else" with branch **"Booked"** (tag includes `call-booked`; nothing under it). Under **"None"**: Send Email **BC-02** → "If/Else" with branch **"Mkt OK"** (tag includes `sms-mkt-ok`) → Send SMS **BC-01**.
5. - [ ] Save → Publish → Save.
   - Per D4: when Calendly emails you a booking, add tag `call-booked` to that contact.

### A6 · Workflow "FC1y - YES reply" (2 min)
1. - [ ] Create `FC1y - YES reply`. Trigger: "Customer Replied" *(label may read "Customer Reply")*. Filters: Reply channel **SMS**, and message **contains** `YES` *(label may read "Contains phrase"; the match should ignore upper/lower case, which Block I checks)*.
2. - [ ] "If/Else" with branch **"Registered"** (tag includes `fc-registered`) → "Add Contact Tag" `confirmed-yes` → Send SMS **FC1-03**.
3. - [ ] Save → Publish → Save.
   - Any other reply lands in Conversations for you or your setter to answer by hand.

---

## BLOCK B · Survey: 5 taps, no re-asked contact info (5 min)
Go to Sites → "Surveys" → "Seat Setup Survey - Nov 18" → "Edit" (the pencil or "Builder").

**Don't clone or recreate this survey.** paste/11 and FC2 point at its ID. If neither rule set below can be built in this survey's logic screen, stop and tell me.

- [ ] Rename it (top-left name) to `Seat Setup Survey - Weekly Class`.
- [ ] Delete the slide **"How much time can you give this each day?"**. Hover the slide in the left list → trash icon.
- [ ] Delete the slide **"Where are you located?"**.
- [ ] Check the remaining order: 1 *What best describes you*, 2 *Made money online before*, 3 *Pay you each month within 6 months*, 4 *Ready to invest*, 5 *When do you want to get started* (plus contact fields).
- [ ] On the last slide, **delete the Phone field** and the **Terms & Conditions / SMS consent field**. Keep **Email**.
  - Click Email → change its label to `Confirm your email (we send your class link here)`.
- [ ] Settings / Options panel *(label may read "Survey Settings", "Options" or the gear icon)*:
  - **"Back button": ON**
  - "Progress bar": ON
  - Auto-advance: ON
  - **"Sticky contact": ON**
  - "Disable/Enable partial contact creation": leave as is (ON)
- [ ] On-submit default action *(label may read "On Submit", "Footer → Action" or "Thank you / Redirect")*: **Redirect to URL** → `https://class.affiliate-launchpad.com/starter-kit`.
- [ ] "Conditional Logic" *(label may read "Logic" or "Rules")*. **Delete both old rules**, then add:
  - **Rule 1 (AND):** Investment **is** `$2,000 to $5,000` AND Start **is not** `Just exploring for now` → **Redirect to URL** `https://class.affiliate-launchpad.com/book-call`
  - **Rule 2 (AND):** Investment **is** `$5,000 or more` AND Start **is not** `Just exploring for now` → **Redirect to URL** `https://class.affiliate-launchpad.com/book-call`
  - **If "is not" isn't offered:** use this order instead, because rules run top-down:
    - Rule 1: Start **is** `Just exploring for now` → Redirect `/starter-kit` (full URL)
    - Rule 2 (OR): Investment is `$2,000 to $5,000` OR `$5,000 or more` → Redirect `/book-call` (full URL)
- [ ] "Save".

## BLOCK C · Registration form: 3 fields + hidden tracking (8 min)
**First create the tracking fields (2 min):**
- [ ] Settings → "Custom Fields" → "+ Add Field" → "Single Line" (text). Create five fields:
  - `UTM Source`
  - `UTM Medium`
  - `UTM Campaign`
  - `UTM Content`
  - `UTM Term`
  - Put them in any folder, e.g. "Tracking".

**Then edit the form:** Sites → "Forms" → "Webinar Registration - Nov 18" → "Edit"/"Builder".
- [ ] Rename it to `Webinar Registration - Weekly Class`.
- [ ] Drag fields into this order: **First name → Email → Phone → consent checkbox(es) → button**.
- [ ] Click First name → tick **"Required"**.
- [ ] Click Phone → keep "Required". Set its help or short text *(label may read "Short label", "Placeholder" or "Help text")* to:
  `We text you the live link + a reminder 1 hour before. No spam.`
- [ ] Click the consent checkbox(es) → make sure **"Required" is OFF** and nothing is pre-checked *(label may read "Default checked")*.
- [ ] Under the button, in the existing footer text element, add the line `100% free · Takes 20 seconds`.
- [ ] Left panel → "Custom Fields" tab → drag in **UTM Source**. In its settings, tick **"Hidden"** and set **"Query Key"** *(label may read "Query key / Parameter")* to `utm_source`.
  - Repeat for UTM Medium (`utm_medium`), UTM Campaign (`utm_campaign`), UTM Content (`utm_content`) and UTM Term (`utm_term`).
- [ ] "Save".

## BLOCK D · Sitewide code + each page's code (8 min)
Go to Sites → "Funnels" → **"Free Class - Nov 18 Webinar"**.

**Backup habit (10 seconds per page):** before pasting, click inside the old code → Cmd+A → Cmd+C → paste it into a Notes doc titled with the page name. Then paste the new code.

**D1 · Sitewide (the most important part):**
- [ ] *(Only if D1 = no Dec 16 class:)* In `paste/01-global-HEAD-tracking-code.html`, change `SKIP=[]` to `SKIP=['2026-12-16']` before copying.
- [ ] Funnel → "Settings" tab → **"Head tracking code"** → replace everything with `launch/paste/01-global-HEAD-tracking-code.html`.
- [ ] Same page → **"Body tracking code"** *(label may read "Footer tracking code")* → replace everything with `launch/paste/02-global-BODY-tracking-code.html`.
- [ ] "Save".

**D2 · Each page:**
- For each step in the left "Steps" list: click the step → "Edit" *(label may read "Edit Page")*.
- In the builder, click the **Custom Code element**. It's the one holding `<div class="al">`; its label may read "Code", "Custom JS/HTML" or "HTML".
- Then "Open Code Editor" → Cmd+A → paste → "Save" (element) → "Save" (top right). If the builder shows "Publish", click it after Save. Then close the builder.

| ✓ | Step | Paste file |
|---|---|---|
| [ ] | `/` (free-class / home) | `launch/paste/10-home-custom-code.html` |
| [ ] | `/seat-setup` | `launch/paste/11-seat-setup-custom-code.html` |
| [ ] | `/starter-kit` | `launch/paste/12-starter-kit-custom-code.html` |
| [ ] | `/prompt-pack` | `launch/paste/13-prompt-pack-custom-code.html` |
| [ ] | `/youre-in` | `launch/paste/14-youre-in-custom-code.html` |
| [ ] | `/book-call` | `launch/paste/15-book-call-custom-code.html` (**not** 15b: the survey now does the filtering) |

`/call-confirmed`, `/privacy-policy` and `/terms` don't change. Privacy and Terms keep the Plainfield address.

## BLOCK E · /replay step + /join redirect (4 min)
**E1 · Replay page**
- [ ] In the same funnel → "+ Add New Step" *(label may read "Add Step")*. Name: `Replay`. Path: `replay` → "Create Funnel Step".
- [ ] Hover the new step → "Create from Blank" *(label may read "Blank page")* → "Edit".
- [ ] Add a Section → full-width Row → drag in a **Custom Code** element → "Open Code Editor" → paste all of `launch/paste/20-replay-page.html` → Save → Save (top right). If the builder shows "Publish", click it after Save.
  - Leave `var VIDEO = ""` empty for now. The page shows "processing" until you add the recording on Wed night.

**E2 · /join → Skool** (needs D5)
- [ ] Open the same screen where `/live` → Zoom is set up: Settings → "Domains" → `class.affiliate-launchpad.com` → ⋮ / gear → "URL Redirects" *(older layout: Sites → "URL Redirects")*.
- [ ] "+ Add Redirect" *(label may read "Add URL Redirect")*:
  - Domain: `class.affiliate-launchpad.com`
  - Path: `/join`
  - Redirect to: **your Skool join URL**
  - Type: **Temporary (302)** if offered. Then you can change the target later without browser caching getting in the way.
  - "Save".

## BLOCK F · SEO titles (5 min)
For each step: "Edit" → gear / **"Settings"** (top-left of the builder) → **"SEO Meta Data"** → fill in → "Save".

| ✓ | Step | Title | Description |
|---|---|---|---|
| [ ] | `/` | `Free Live Class: Get Paid Per Lead With AI \| Wed 8PM ET` | `Free live Zoom class with Karl. Watch the pay-per-lead system built live with AI. No product, no experience. Save your free seat.` |
| [ ] | `/seat-setup` | `Personalize your class \| Affiliate Launchpad` | (leave blank) |
| [ ] | `/starter-kit` | `One-time offer: AI Affiliate Starter Kit` | (blank) |
| [ ] | `/prompt-pack` | `AI Prompt Pack` | (blank) |
| [ ] | `/youre-in` | `You're registered \| Affiliate Launchpad` | (blank) |
| [ ] | `/book-call` | `Book your strategy call` | (blank) |
| [ ] | `/call-confirmed` | `Your call is booked` | (blank) |
| [ ] | `/replay` | `Class Replay \| Affiliate Launchpad` | (blank) |

(The `\|` above is a plain `|`. Type it without the backslash.)

- [ ] Home only, optional: "Social Image" → upload a 1200×630 image reading `FREE LIVE CLASS · WED DEC 9 · 8PM ET`. Skip it if you don't have one; the title and description alone fix the bare-URL link preview.

## BLOCK G · Whop redirect (3 min)
- [ ] whop.com → your dashboard → the **AI Affiliate Starter Kit** product → its **$27 plan** (`plan_xBabn0RvYtEAY`) → settings → **"Redirect URL"** *(label may read "Post-checkout redirect" or "Success URL")* → `https://class.affiliate-launchpad.com/youre-in` → Save.
- [ ] Same for **AI Prompt Pack**, $17 plan (`plan_y9xgSWk4oQoWo`).
- If Whop has no redirect setting, tell me. The fallback is to put the class date and the `/live` link in Whop's purchase email.

## BLOCK H · The rest of the workflows (≈30 min; any time before Wed 5 PM)

### H1 · Post-class workflows first, then hook them into FC1
**Build `NS - No-show replay`** (no trigger; contacts are added by FC1):
- [ ] "Add Contact Tag" `fc-no-show`
- [ ] Wait **Wed Dec 9, 10:15 PM** → Send Email **NS-01**
- [ ] Wait **Thu Dec 10, 11:00 AM** → Send SMS **NS-02**
- [ ] Wait **Thu Dec 10, 12:00 PM** → Send Email **NS-03**
- [ ] Wait **Fri Dec 11, 3:00 PM** → Send Email **NS-04**
- [ ] Wait **Fri Dec 11, 4:00 PM** → Send SMS **NS-05**
- [ ] Add a "Goal Event" step *(label may read "Goal")*: Contact Tag added `bought-skool`. This pulls buyers out at once.
- [ ] Use the same Wait settings as Block A ("Skip all outbound… till next wait" if passed).
- [ ] Save → Publish.

**Build `PC - Attendee follow-up`** (no trigger):
- [ ] Wait **Wed Dec 9, 10:15 PM** → Send Email **PC-01**
- [ ] Wait **Thu Dec 10, 1:00 PM** → Send Email **PC-02**
- [ ] Wait **Fri Dec 11, 3:00 PM** → Send Email **PC-04**
- [ ] "Goal Event": tag added `bought-skool`.
- [ ] Save → Publish.

**Build `PC-sms - Attendee texts`** (no trigger). The marketing texts sit in their own workflow so a single If/Else gates both:
- [ ] "If/Else" with branch **"Mkt OK"**: tag includes `sms-mkt-ok`. Under it:
  - Wait **Thu Dec 10, 2:00 PM** → Send SMS **PC-03**
  - Wait **Fri Dec 11, 4:00 PM** → Send SMS **PC-05**
- [ ] "Goal Event": tag added `bought-skool`.
- [ ] Save → Publish.
- [ ] Go back to `PC - Attendee follow-up` and make its **first** step "Add to Workflow" → `PC-sms - Attendee texts`. Save.

**Hook them into FC1** (open FC1; edits to a published workflow apply to contacts still waiting):
- [ ] At the **end of the main path**: under the last "None" (after FC1-16) **and** under the 8:10 "Quiet" branch:
  - Wait **Wed Dec 9, 10:15 PM** (rename it `WAIT 10:15`)
  - Then "If/Else" with branches:
    - **"Bought"**: tag includes `bought-skool` → nothing
    - **"Attended"**: tag includes `attended-live` → "Add to Workflow" *(label may read "Add To Workflow")* → `PC - Attendee follow-up`
    - **"None"** → "Add to Workflow" → `NS - No-show replay`
  - Build it once under "None", then make the "Quiet" branch "Go To" → `WAIT 10:15`.
- [ ] Wednesday "8PM hour" branch: add "Go To" → `WAIT 10:15`.
- [ ] Wednesday "None" (9 PM+) branch, after FC1b-05: "Add to Workflow" → `NS - No-show replay`.
- [ ] "Thu-Sat" branch: "Add Contact Tag" `fc-registered`, then "Add to Workflow" → `NS - No-show replay`. These people missed the class but still get the replay until Fri 10 PM.
- [ ] Save (it stays Published).

### H2 · Buyer welcome
- [ ] Create `BW - Buyer welcome`. Trigger: "Contact Tag" added `bought-skool`.
- [ ] Send Email **BW-01** (fill the D6 line).
- [ ] Send SMS **BW-02**.
- [ ] Wait "Time Delay" **1 day** → Send Email **BW-03**.
- [ ] Wait "Time Delay" **2 days**, Advanced Window 11:00 AM–7:00 PM → Send SMS **BW-04**.
- [ ] Save → Publish.
- Buyers get `bought-skool` by hand: you or your moderator add it from Skool's new-member list.

### H3 · Starter Kit nudge
- [ ] Create `SK - Starter Kit nudge`. Trigger: "Contact Tag" added `fc-starter-path`.
- [ ] Wait "Time Delay" **2 hours**.
- [ ] "If/Else" with branches:
  - **"Bought"**: tag includes `bought-starter-kit` OR `bought-prompt-pack` → nothing
  - **"After class"**: Current Day of Week is Thursday, Friday or Saturday → nothing
- [ ] Under **"None"**:
  - "Add Contact Tag" `starter-kit-skipped`
  - Send Email **SK-01**
  - "If/Else" **"Mkt OK + early week"**: tag includes `sms-mkt-ok` AND Current Day of Week is Sunday, Monday or Tuesday
    - Under it: Wait "Time Delay" 1 minute, Advanced Window 11:00 AM–7:00 PM → Send SMS **SK-02**
- [ ] Save → Publish.

### H4 · Check FC3 (Whop purchase) tags (2 min)
- [ ] Automation → Workflows → **FC3 Whop Purchase** → open the two "Add Contact Tag" steps.
- [ ] If they read `buyer-starter-kit` / `buyer-prompt-pack`, change them to **`bought-starter-kit`** / **`bought-prompt-pack`**. The nudge and post-class flows use those names.
- [ ] Save. Don't change anything else in FC3.

## BLOCK I · Test with your own contact (8 min)
1. - [ ] On your phone, open:
   `https://class.affiliate-launchpad.com/?utm_source=instagram&utm_medium=social&utm_campaign=dec9&utm_content=ig1`
   - Check: the page shows **Wed Dec 9** and **Zoom**, and the countdown doesn't flash zeros.
2. - [ ] Register with your first name, an email you can read, and your phone. **Tick both boxes.**
   - Expect: you land on `/seat-setup` with "5 quick taps".
3. - [ ] Within 2 minutes:
   - Confirmation **email FC1-01** arrives (check spam). The footer shows the Oak Park address and an unsubscribe link.
   - **SMS FC1-02** arrives.
   - **No `[` brackets** appear anywhere in the messages.
4. - [ ] Reply `yes` (lowercase) to the text. Expect the **FC1-03** reply and tag `confirmed-yes`.
5. - [ ] Contacts → open yourself and check:
   - Tags: `fc-registered`, `sms-ok`, `sms-mkt-ok`
   - **UTM Source = instagram, UTM Content = ig1**
   - If the UTM fields are empty, tell me. The iframe isn't passing the URL; it's a small code fix on my side, not yours.
6. - [ ] Survey: answer **"$2,000 to $5,000"** + **"Right away"**.
   - Expect: the whole tab goes to **/book-call** and Calendly appears immediately (no gate questions).
   - Tags `fc-survey-done` + `fc-call-path` are added. Your hot-lead SMS arrives.
   - The survey answers land on the **same** contact (the sticky contact is working).
7. - [ ] Open `https://class.affiliate-launchpad.com/seat-setup` again and answer **"$5,000 or more" + "Just exploring for now"**. Expect **/starter-kit**.
   - Tap **Yes**: the Whop $27 checkout opens. Close it.
8. - [ ] Automation → Workflows → FC1 → "Enrollment History" *(label may read "Execution Logs")*. You should be waiting at **Mon Dec 7, 11:00 AM**. (The skip-if-passed behaviour itself was proven in A0.)
   - If you're further down, past-time waits are not being skipped. Stop and tell me before the re-invite.
9. - [ ] Open `/youre-in` and `/replay` on your phone. Both load. `/replay` shows the countdown to Fri 10 PM.
10. - [ ] Optional (5 min): real $27 Whop purchase on your phone → confirm it lands on `/youre-in` and FC3 adds `bought-starter-kit` → refund it in Whop.

You'll keep receiving FC1 reminders as yourself. That's useful: it's your live check that each one fires.

---

## Re-invite the 29 earlier registrants (5 min, right after Block I passes)
They signed up before any workflow was published, so they never got anything. Adding them to FC1 by hand now gives them everything from the confirmation onward.

1. - [ ] **Contacts** → "Smart Lists" *(label may read "All" with "Advanced Filters")* → "More Filters"/"Add Filter":
   - **Source** **is** `Webinar Registration - Nov 18`, OR **Source** **is** `Seat Setup Survey - Nov 18`
   - **Email** **is not empty**
2. - [ ] **Remove from the selection** (untick):
   - Your own test contacts: the one with your personal phone, the `karl@bestgoat3llc.com` one, and the one you just tested with
   - The Whop test (`marcus@shinetime.example`)
   - Any `example.com` demo contacts
   - Anyone without both email and phone
   - Click "Save as Smart List" → name `Re-invite Dec 6`.
3. - [ ] **Mark the survey finishers first**, so FC2b doesn't tell them their setup is unfinished. In that list, add filter "If this is a fit, how much are you ready to invest…" **is not empty**. Then:
   - Select all → bulk action **"Add Tag"** → `fc-survey-done`.
   - If any of them answered `$2,000 to $5,000` or `$5,000 or more` **and** did *not* answer "Just exploring for now" to the start question: add `fc-call-path` (that also sends you the hot-lead alert), and call or text them yourself today.
4. - [ ] **Consent split** (from Sites → Forms → Submissions):
   - Everyone who ticked the **non-marketing** box: select → "Add Tag" `sms-ok`.
   - Everyone who **also** ticked the **marketing** box: "Add Tag" `sms-mkt-ok`. Per the audit, 28 of the 29 submissions ticked both and 1 ticked only non-marketing.
   - Anyone who ticked **neither**: open the contact → "DND" → turn on **SMS**. They then get emails only.
   - FL/MD numbers (phone starts with any of the area codes in A1b): "Add Tag" `quiet-8pm`.
5. - [ ] Back to the full `Re-invite Dec 6` list → select all → bulk action **"Add to Workflow"** *(label may read "Add to Automation"; it's in the bulk-action bar that appears after selecting)* → choose **FC1 - Dec 9 Show-Up** → send to all at once *(if asked: "All at once", not drip)* → "Add".
   - FC1 adds `fc-registered` itself. Within about 2 minutes they get FC1-01 by email, plus FC1-02 by text **only** if they have SMS consent (DND blocks the rest).
   - FC1-02 asks them to reply YES, and FC1y answers.
6. - [ ] Spot-check 2 of them in Conversations: email sent, and SMS sent or skipped as expected.

---

## Wednesday night (not part of this sitting; about 10 min right after class)
- [ ] By **10:10 PM**:
  - Zoom → Reports → Webinar → Attendee report → export CSV.
  - GHL Contacts → "Import" → map Email → add tag `attended-live` → update existing contacts.
  - The 10:15 PM split reads this tag. If you miss it, everyone without the tag gets the replay track (NS). NS-01 is worded to work for attendees too, so this is safe but less targeted.
- [ ] When Zoom's cloud recording is ready, open the `/replay` step → code editor → set `var VIDEO = "…"` to the recording share link → Save. Until then the page shows "processing".
- [ ] Tag Skool buyers `bought-skool` as they join.
- [ ] Before 10:15 PM, reread PC-01 and NS-01 in their workflows. If the class didn't cover the recap points, or you changed the bonus, edit them now.
- [ ] Attendees you recognise by name in Zoom who aren't in the import: add `attended-live` to them by hand if there's time. Anyone untagged gets NS-01, which works for attendees too.
- [ ] **Thursday:** if D1 = weekly class, tell me. I'll prepare a duplicate of FC1 dated Dec 16 for you to publish. Until then, anyone registering after Thursday gets only the replay sequence.

## Not in this runbook (on purpose)
- **Calendly booking form**: make the "what changes for your family" question optional; add 24h/1h reminders; set the confirmation redirect to `/call-confirmed` (04 §4). These are done in Calendly, not GHL.
- **FC4/FC5** (call booked / no-show rescue): deferred per D4.
- **Meta/TikTok pixel**: add it to the Head tracking code later. Paste it below the `paste/01` code, never instead of it.

---

# COPY DECK
Paste exactly. `{{…}}` are GHL merge fields; insert them from the `{}` picker if typing doesn't work. Lines starting with **Subject:** and **Preview:** go in those boxes, not the body.

### 0 · Standard email footer (append to EVERY email)
```
---
Earnings disclaimer: Any results mentioned are not typical. We make no
income guarantees; outcomes depend on your effort, skills, offers, traffic
and market conditions. Affiliate Launchpad LLC, {{custom_values.business_address}}.
Unsubscribe:
```
After `Unsubscribe:` insert the unsubscribe link from the `{}` picker (search "unsubscribe"). If the picker has none, delete the `Unsubscribe:` line; GHL's own footer covers it (Block I step 3 checks).

## FC1 (main path)

**FC1-01 · EMAIL**
Subject: `You're in: {{custom_values.class_title}}`
Preview: `Wed Dec 9, 8PM ET. Save this link.`
```
Hey {{contact.first_name}},

You're registered for the free live class:

"Get Paid Every Time a Stranger Fills Out a Form, Using AI"
Wednesday, December 9 at 8:00 PM ET (5 PM PT)

Your join link (save it, it's the only one you need):
{{custom_values.class_join_link}}

Do these 3 things now (2 minutes):

1) Add it to your calendar: {{custom_values.calendar_link}}
   The invite already has the join link inside, so it's on your phone.

2) Finish your seat setup (5 quick taps):
   {{custom_values.survey_link}}
   Your answers help us point you to the right resources for where you're starting.

3) If you opted into texts, reply YES to our text so we know you're coming.
   We'll also text you the link right as we go live.

What you'll see on the class:
- How pay-per-lead offers work (you can get paid when someone fills out
  a form, no sale required)
- How to use AI to build the content and pages that send people to those forms
- A live walkthrough you can copy, plus Q&A

Want to hang out before class? Join the free Telegram group:
{{custom_values.telegram_link}}

See you Wednesday,
Karl + the Affiliate Launchpad team

P.S. Best on a laptop, but your phone works fine. Come a few minutes early.
```

**FC1-02 · SMS**
```
Affiliate Launchpad: You're in, {{contact.first_name}}! Your free live AI class is Wed 12/9 at 8PM ET. Reply YES to confirm you'll be there. Msg&data rates may apply. Reply STOP to opt out, HELP for help.
```

**FC1-03 · SMS (FC1y YES reply)**
```
Affiliate Launchpad: Locked in. Join link for Wed 8PM ET: https://class.affiliate-launchpad.com/live Add it to your calendar so you don't miss it: {{custom_values.calendar_link}}
```

**FC1-04 · EMAIL (Mon 11 AM)**
Subject: `The form-fill model in 60 seconds`
Preview: `Why you can get paid without anyone buying anything`
```
Hey {{contact.first_name}},

Quick primer before Wednesday so you get more out of the class.

Most people think affiliate marketing means convincing someone to BUY.
Pay-per-lead (often called CPL or CPA) works differently: some companies
pay a commission when someone fills out a form. A quote request, a
free trial, a sign-up.

Three moving parts:
1) The offer: a company that pays per qualified lead
2) The bridge: a simple page or piece of content that explains the offer
3) The traffic: people who might actually want it

On Wednesday Karl will show how he uses AI to help with #2 and #3,
live, so you can see the real steps, not just slides.

Homework (optional, 2 min): think of one thing people around you
are always asking about, like insurance quotes, home services or
software trials. Bring it to the Q&A.

Class: Wed Dec 9, 8PM ET
Join: {{custom_values.class_join_link}}

Haven't done your seat setup yet? {{custom_values.survey_link}}

Karl + the Affiliate Launchpad team

Commissions and approval rules vary by network and offer. Results are
not typical, and there's no guarantee you'll earn anything.
```

**FC1-05 · EMAIL (Tue 11 AM)**
Subject: `Tomorrow night: what to have ready`
Preview: `3 things that make the class 10x more useful`
```
Hey {{contact.first_name}},

We're live tomorrow, Wednesday at 8PM ET. Here's how to show up ready:

1) A free AI tool open in a browser tab (any chat assistant works)
2) Something to take notes with
3) About 90 minutes blocked off. The live build and Q&A
   come in the second half, so stay to the end.

What we'll cover:
- Where pay-per-lead offers come from and how approval works
- Using AI to draft the page and short videos that send people to the form
- The mistakes that get new affiliates' accounts rejected
- Live Q&A

Your join link: {{custom_values.class_join_link}}
Calendar: {{custom_values.calendar_link}}

Karl will also share how the paid community works at the end, for anyone
who wants help going further. The class itself is free, and there's
plenty you can use without buying anything.

See you tomorrow,
Karl + the Affiliate Launchpad team
```

**FC1-06 · SMS (Tue 7 PM)**
```
Affiliate Launchpad: {{contact.first_name}}, your free live AI class is TOMORROW (Wed) at 8PM ET. Join here: https://class.affiliate-launchpad.com/live Set a phone alarm for 7:55PM. Reply STOP to opt out.
```

**FC1-07 · EMAIL (Tue 8 PM)**
Subject: `24 hours from now`
Preview: `Your link for tomorrow's live class`
```
Hey {{contact.first_name}},

Exactly 24 hours from now we go live:

"Get Paid Every Time a Stranger Fills Out a Form, Using AI"
Wednesday 8:00 PM ET / 7 CT / 6 MT / 5 PT

Join: {{custom_values.class_join_link}}

If you haven't added it to your calendar yet, do it now, it takes
10 seconds: {{custom_values.calendar_link}}

Karl + the Affiliate Launchpad team
```

**FC1-08 · EMAIL (Wed 9 AM)**
Subject: `Tonight 8PM ET (your link inside)`
Preview: `Today's the day`
```
Morning {{contact.first_name}},

It's class day. Tonight at 8PM ET.

Join link: {{custom_values.class_join_link}}

Quick plan for today:
- Put a 7:55PM alarm on your phone right now
- Finish your seat setup if you haven't: {{custom_values.survey_link}}
- Show up live. Questions get answered live, and the replay won't stay up long.

Karl + the Affiliate Launchpad team
```

**FC1-09 · SMS (Wed 12 PM)**
```
Affiliate Launchpad: It's class day, {{contact.first_name}}. Your free live AI class is tonight 8PM ET (5PM PT). Link: https://class.affiliate-launchpad.com/live Set a 7:55PM alarm now so you don't miss the start.
```

**FC1-10 · EMAIL (Wed 5 PM)**
Subject: `3 hours: here's what happens first`
Preview: `Don't miss the first 10 minutes`
```
{{contact.first_name}}, we're live in 3 hours (8PM ET).

The start of class lays the foundation for everything after it,
so joining on time makes the rest much easier to follow.

Join: {{custom_values.class_join_link}}

Tip: if you're on your phone, install the free Zoom app now so you're not
stuck downloading it at 8:01.

Karl + the Affiliate Launchpad team
```

**FC1-11 · SMS (Wed 7 PM)**
```
Affiliate Launchpad: 1 hour to go, {{contact.first_name}}. Free class starts 8PM ET sharp. Join here: https://class.affiliate-launchpad.com/live (Zoom app works best on phone)
```

**FC1-12 · EMAIL (Wed 7 PM)**
Subject: `Starting in 1 hour`
Preview: `Your join link`
```
{{contact.first_name}}, we start in 60 minutes.

Join here: {{custom_values.class_join_link}}

Doors open about 7:55PM ET. Say hi in the chat and tell us where you're watching from.

Karl + the Affiliate Launchpad team
```

**FC1-13 · SMS (Wed 7:45 PM)**
```
Affiliate Launchpad: 15 min, {{contact.first_name}}! Doors are opening. Tap to join: https://class.affiliate-launchpad.com/live
```

**FC1-14 · SMS (Wed 8:00 PM; not for `quiet-8pm`)**
```
Affiliate Launchpad: We're LIVE now. Join here: https://class.affiliate-launchpad.com/live
```

**FC1-15 · EMAIL (Wed 8:00 PM)**
Subject: `We're live: join now`
Preview: `Tap to join`
```
We're live right now.

Join: {{custom_values.class_join_link}}

Karl + the Affiliate Launchpad team
```

**FC1-16 · SMS (Wed 8:10 PM; not for `quiet-8pm`)**
```
Affiliate Launchpad: {{contact.first_name}}, we started 10 min ago and there's plenty of class left. Hop in: https://class.affiliate-launchpad.com/live
```

**FC1-17 · EMAIL (Wed 8:10 PM)**
Subject: `We started. You can still hop in`
Preview: `The good part is still coming`
```
{{contact.first_name}}, we kicked off 10 minutes ago. Most of the class,
including Q&A, is still ahead.

Jump in: {{custom_values.class_join_link}}

Karl + the Affiliate Launchpad team
```

## FC1, Wednesday (late-registration) branch

**FC1b-01 · EMAIL**
Subject: `You're in. It's TONIGHT at 8PM ET`
Preview: `Save this link`
```
Hey {{contact.first_name}},

Perfect timing. The free live class is TONIGHT:

"Get Paid Every Time a Stranger Fills Out a Form, Using AI"
Today, Wednesday Dec 9, 8:00 PM ET (5 PM PT)

Join link: {{custom_values.class_join_link}}

Before tonight:
1) Add it to your calendar: {{custom_values.calendar_link}}
2) Set a 7:55PM alarm on your phone
3) Do your 30-second seat setup (5 quick taps) so we can point you to the right resources:
   {{custom_values.survey_link}}

Free Telegram group: {{custom_values.telegram_link}}

See you tonight,
Karl + the Affiliate Launchpad team
```

**FC1b-02 · SMS (registered before 7 PM)**
```
Affiliate Launchpad: You're in, {{contact.first_name}}! Your free live AI class is TONIGHT at 8PM ET. Reply YES to confirm you'll be there. Msg&data rates may apply. Reply STOP to opt out, HELP for help.
```

**FC1b-03 · SMS (registered 7:00–7:59 PM)**
```
Affiliate Launchpad: You're in, {{contact.first_name}}! We start at 8PM ET, minutes from now. Your join link: https://class.affiliate-launchpad.com/live Msg&data rates may apply. Reply STOP to opt out, HELP for help.
```

**FC1b-04 · SMS (registered 8:00–8:59 PM)**
```
Affiliate Launchpad: You're in, {{contact.first_name}}, and we're LIVE right now. Jump in: https://class.affiliate-launchpad.com/live Msg&data rates may apply. Reply STOP to opt out, HELP for help.
```

**FC1b-04 email · EMAIL**
Subject: `We're live right now: join`
Preview: `Tap to join`
```
{{contact.first_name}}, you signed up right as we went live. Jump in now:
{{custom_values.class_join_link}}

Karl + the Affiliate Launchpad team
```

**FC1b-05 · EMAIL (registered 9 PM or later)**
Subject: `You just missed us. Replay coming`
Preview: `We'll send it tonight`
```
Hey {{contact.first_name}},

The live class just wrapped. You're registered, so we'll email you the
replay as soon as it's ready. It stays up
until {{custom_values.replay_deadline}}.

Karl + the Affiliate Launchpad team
```

## FC2b / FC2c (survey abandon, call path)

**FC2-01 · SMS**
```
Affiliate Launchpad: {{contact.first_name}}, your class seat setup is almost done, just 5 quick taps. It helps us send you the right resources: https://class.affiliate-launchpad.com/seat-setup
```

**FC2-02 · EMAIL**
Subject: `Your seat setup isn't finished`
Preview: `5 quick taps (about 30 seconds)`
```
Hey {{contact.first_name}},

You're registered for Wednesday's class (8PM ET), but your seat
setup isn't finished yet.

Finish it here (about 30 seconds): {{custom_values.survey_link}}

Why it matters: your answers help us send you the right resources
for where you're starting.

Your join link for Wednesday: {{custom_values.class_join_link}}

Karl + the Affiliate Launchpad team
```

**FC2-03 · SMS (marketing; next day)**
```
Affiliate Launchpad: Quick one, {{contact.first_name}}. Your class seat setup is still open. Finish here: https://class.affiliate-launchpad.com/seat-setup Plus a $27 Starter Kit if you want a head start: https://class.affiliate-launchpad.com/starter-kit
```

**BC-01 · SMS (marketing)**
```
Affiliate Launchpad: {{contact.first_name}}, based on your seat setup, you can book a strategy call with our team. Pick a time here: https://class.affiliate-launchpad.com/book-call
```

**BC-02 · EMAIL**
Subject: `Your strategy call link`
Preview: `Pick a time that works for you`
```
Hey {{contact.first_name}},

Based on your seat setup answers, you can book a free one-on-one strategy
call to map out a plan. Pick a time: {{custom_values.book_call_link}}

Already booked? You're all set, ignore this.

You're still registered for Wednesday's class: {{custom_values.class_join_link}}

Karl + the Affiliate Launchpad team
```

## SK (Starter Kit nudge, Block H3)

**SK-01 · EMAIL**
Subject: `Want a head start before Wednesday?`
Preview: `The $27 Starter Kit`
```
Hey {{contact.first_name}},

You're all set for Wednesday's class. Nothing else is required.

If you'd like a head start, the Starter Kit is $27:
- Offer Finder cheat sheet: 25 pay-per-lead and pay-per-call offers and where to apply
- 30 AI video scripts and prompts for TikTok, Reels and Shorts
- A done-for-you lead page template plus AI follow-up text scripts
30-day money-back guarantee.

Grab it here: {{custom_values.starter_kit_link}}

Prefer something smaller? The AI Prompt Pack is $17:
{{custom_values.prompt_pack_link}}

Either way, see you Wednesday at 8PM ET: {{custom_values.class_join_link}}

Karl + the Affiliate Launchpad team

No guarantee of results; results are not typical.
```

**SK-02 · SMS (marketing)**
```
Affiliate Launchpad: {{contact.first_name}}, totally optional, but if you want a head start before Wed's class, the $27 Starter Kit is here: https://class.affiliate-launchpad.com/starter-kit See you at 8PM ET.
```

## NS (no-show replay, Block H1)

**NS-01 · EMAIL (Wed 10:15 PM)**
Subject: `The class replay is up (48 hours only)`
Preview: `Up for 48 hours`
```
Hey {{contact.first_name}},

Thanks for registering for tonight's class.

Whether you caught it live or missed it, here's the replay:
{{custom_values.replay_link}}

It's up until {{custom_values.replay_deadline}}, then it comes down.

What's inside:
- The pay-per-lead model explained
- The live AI build
- The Q&A at the end

At the end Karl explains the Affiliate Launchpad community
($97/month or $497/year) for people who want ongoing help. Totally optional.
Join here: {{custom_values.skool_link}}

Class-only bonus: join by {{custom_values.offer_deadline}} and you also get
the Starter Kit + Prompt Pack free ($44 value), plus a free 1:1 30-minute
launch-plan call on the yearly plan. After the deadline, both bonuses are gone.

Karl + the Affiliate Launchpad team

Results are not typical and there's no guarantee of earnings.
```

**NS-02 · SMS (Thu 11 AM)**
```
Affiliate Launchpad: {{contact.first_name}}, the replay of last night's free AI class is up until Fri 10PM ET: {{custom_values.replay_link}} Reply STOP to opt out.
```

**NS-03 · EMAIL (Thu 12 PM)**
Subject: `Did you get a chance to watch?`
Preview: `Replay is up until Friday 10PM ET`
```
Hey {{contact.first_name}},

Quick nudge: the replay is up until Friday at 10PM ET.

{{custom_values.replay_link}}

Short on time? Watch the first 15 minutes. That's the whole model.
Then jump to the Q&A.

Karl + the Affiliate Launchpad team
```

**NS-04 · EMAIL (Fri 3 PM)**
Subject: `Replay comes down tonight at 10PM ET`
Preview: `Last call`
```
Hey {{contact.first_name}},

Heads up: the replay comes down tonight at 10PM ET.

{{custom_values.replay_link}}

If you watch and want help going further, the community details are
at the end of the video.

Karl + the Affiliate Launchpad team
```

**NS-05 · SMS (Fri 4 PM)**
```
Affiliate Launchpad: Last call, {{contact.first_name}}. The class replay comes down tonight at 10PM ET: {{custom_values.replay_link}}
```

## PC (attendee follow-up, Block H1)
The class bonus below is a promise. Honor it exactly through Fri Dec 11, 10 PM ET, or delete the bonus paragraphs before publishing.

**PC-01 · EMAIL (Wed 10:15 PM)**
Subject: `Thanks for coming live tonight (links inside)`
Preview: `Recap, replay and the community link`
```
Hey {{contact.first_name}},

Thanks for hanging out live tonight. Here's everything in one place:

Replay (up until {{custom_values.replay_deadline}}):
{{custom_values.replay_link}}

Quick recap:
1) Pay-per-lead offers can pay when someone completes a form, no sale needed
2) AI helps with the slow parts: drafting the page, scripts and posts
3) Consistency and offer approval matter more than any single trick

If you want help putting it into action, the Affiliate Launchpad
community is open:
- $97/month, or
- $497/year
Join here: {{custom_values.skool_link}}

Class-only bonus: join by {{custom_values.offer_deadline}} and you also get
the Starter Kit + Prompt Pack free ($44 value). Join on the yearly plan
and you also get a free 1:1 30-minute launch-plan call with our team.
After the deadline, both bonuses are gone.

Not ready for the community? The Starter Kit ($27) is a smaller first step:
{{custom_values.starter_kit_link}}

Karl + the Affiliate Launchpad team

Results shown on the class are not typical. There's no guarantee of income;
results depend on your effort, offers, traffic and market conditions.
```

**PC-02 · EMAIL (Thu 1 PM)**
Subject: `"I'm brand new, is this for me?"`
Preview: `Honest answers to the 3 questions we got most`
```
Hey {{contact.first_name}},

Three questions people often ask about this:

"I'm brand new. Can I do this?"
The class was built for beginners. The community exists so you're not
figuring out the setup, offer approval and content alone. It still takes
work, and results vary a lot from person to person.

"How much time does it take?"
It depends on your goals and schedule. Slow and consistent beats
burning out in week one.

"Monthly or yearly?"
Monthly ($97) if you want to try it. Yearly ($497) if you know you're
in for the long haul and want the lower overall cost.
Join: {{custom_values.skool_link}}

Replay (up until {{custom_values.replay_deadline}}): {{custom_values.replay_link}}

Karl + the Affiliate Launchpad team

Results are not typical and there's no guarantee of income.
```

**PC-03 · SMS (Thu 2 PM, marketing)**
```
Affiliate Launchpad: Thanks for coming live, {{contact.first_name}}. Replay + community link are in your email. Questions about whether it's a fit? Just reply here and our team will answer. Reply STOP to opt out.
```

**PC-04 · EMAIL (Fri 3 PM)**
Subject: `Replay comes down at 10PM ET tonight`
Preview: `Last reminder from us on this one`
```
Hey {{contact.first_name}},

Last email about this class: the replay (and the walkthrough in it)
comes down tonight at 10PM ET.

Replay: {{custom_values.replay_link}}

If you've decided the community is right for you:
{{custom_values.skool_link}}  ($97/mo or $497/yr)

The class-only bonus (free Starter Kit + Prompt Pack, plus a 1:1
launch-plan call on the yearly plan) also ends at
{{custom_values.offer_deadline}}.

If it's not the right time, no worries at all. You'll still get our
free tips, and the Telegram group is always open:
{{custom_values.telegram_link}}

Karl + the Affiliate Launchpad team

Results are not typical; no income is guaranteed.
```

**PC-05 · SMS (Fri 4 PM, marketing)**
```
Affiliate Launchpad: {{contact.first_name}}, final reminder: the class replay comes down at 10PM ET tonight. Community link + replay are in your email. Reply with any question.
```

## BW (buyer welcome, Block H2)

**BW-01 · EMAIL**
Subject: `Welcome to Affiliate Launchpad. Start here`
Preview: `Your first 3 steps`
```
Hey {{contact.first_name}},

Welcome in. Glad you're here.

Your first 3 steps (about 20 minutes total):
1) Accept your Skool invite and log in: {{custom_values.skool_link}}
   (Check spam/promotions if you don't see it within 10 minutes.)
2) Introduce yourself in the community: name, where you're from, and
   what you want from the next 90 days.
3) Open the "Start Here" module (the first module in the classroom)
   and finish lesson 1.

Your class bonus (if you joined by Fri Dec 11, 10PM ET):
- Starter Kit + Prompt Pack: we'll email your access within 24 hours.
- Yearly members: book your 1:1 launch-plan call: {{custom_values.book_call_link}}

Questions or access issues? Reply to this email and our team will help.

One honest note: the community gives you the steps, the tools and support.
Results still depend on the work you put in, and they vary.

Welcome aboard,
Karl + the Affiliate Launchpad team

Monthly members can cancel anytime from Skool settings; you won't be billed again. Starter Kit and Prompt Pack carry a 30-day money-back guarantee.
```
(D6: if you have the Whop access links, replace the "we'll email your access within 24 hours" line with `- Starter Kit: <link>` and `- Prompt Pack: <link>`.)

**BW-02 · SMS**
```
Affiliate Launchpad: Welcome in, {{contact.first_name}}! Check your email for your Skool login + first 3 steps. Any access issues, just reply here. Reply STOP to opt out of texts.
```

**BW-03 · EMAIL (+1 day)**
Subject: `Did you get into Skool OK?`
Preview: `Quick check-in`
```
Hey {{contact.first_name}}, quick check: were you able to log in and
start lesson 1? If anything is stuck, reply and we'll sort it out.
{{custom_values.skool_link}}

Karl + the Affiliate Launchpad team
```

**BW-04 · SMS (+3 days, 11 AM–7 PM)**
```
Affiliate Launchpad: Hey {{contact.first_name}}, how's the first lesson going? If you're stuck anywhere, reply and our team will help.
```
