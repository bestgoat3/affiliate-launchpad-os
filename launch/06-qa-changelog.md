# 06 - QA consistency pass (Sun Dec 6, 2026)

Scope: `01-pages-audit.md`, `02-ghl-integration-audit.md`, `03-messaging-playbook.md`, `04-forms-optimization.md`, `paste/*.html`.
Precedence: 04 wins on forms, survey and routing; 03 wins on message copy and timing; 01's paste files win on page code.
As-found evidence in the audits (Nov 18 names, "Tuesday" strings, the 7-question survey, the current routing table) was left as-is, because it describes what was found, not what to do.

## Checks run

| Check | Result |
|---|---|
| Class Wed Dec 9, 8PM ET = `2026-12-10T01:00Z` | OK everywhere: `paste/01` FIRST `2026-12-09` HOUR 20; `paste/02` fallback `Date.UTC(2026,11,10,1,0,0)`; `paste/14` Google link `20261210T010000Z/20261210T023000Z` |
| Replay/offer deadline Fri Dec 11, 10PM ET = `2026-12-12T03:00Z` | OK: `paste/20` `END = Date.UTC(2026, 11, 12, 3, 0, 0)`, pill text, 03 custom values and copy |
| URLs and paths (/live, /join, /replay, /seat-setup, /starter-kit, /prompt-pack, /youre-in, /book-call, /call-confirmed) | OK. `/free-class` (legal-page footer link) is the real funnel step path for `/`, so it was left as-is |
| Whop plans | OK: `plan_xBabn0RvYtEAY` = $27 Starter Kit, `plan_y9xgSWk4oQoWo` = $17 Prompt Pack in `paste/12`, `paste/13`, `paste/02`, 01 and 02 |
| SMS (21 blocks in 03) | All ≤ 300 characters with real URLs and a long first name (max 242, FC2-03). No emojis or non-ASCII characters. No "get paid", "income", "pay-per-lead", t.me |
| Merge syntax | All `{{custom_values.x}}` names are in the verified list (after the fixes below) |
| Paste HTML syntax | Playwright (`chromium.launch()`, `setContent`, `pageerror` listener). Each file was loaded alone and each page block was loaded with `paste/01` + `paste/02`. 0 errors before and after the edits |

## Flagged, not changed (owner decision)
- **Live-only bonus.** `paste/02` (registration note, exit popup, form badge) promises a "live-only bonus" for everyone who shows up. The only verified bonus is the Skool class bonus (Starter Kit + Prompt Pack free by Fri Dec 11 10PM ET; yearly also gets a launch-plan call). Replay viewers can get it too, so it isn't live-only. `paste/14` also says people who show up "get the bonuses at the end". Either confirm a real live-only bonus or reword these to "class bonus".
- **Replay page call button.** `paste/20` "Have questions? Book a free call" sends every replay viewer to /book-call. That page says "Based on your answers… you qualify", while 04 reserves /book-call for $2K+ leads who aren't just exploring.
- **Tags not in the verified list:**
  - `buyer-whop-other` (02 FC3; already on a test contact)
  - `call-no-show`, `no-show-1`, `no-show-2` (02 FC5)
  - Create these before publishing those workflows, or map them to existing tags.
- **Custom date fields not in the custom-values list:** `class_datetime` (03 §1) and `next_class_date` (02 FC1b) are optional custom fields. Create them only if used.
- **Scarcity wording.** "spots are limited each week" in `paste/15`/`15b` must be literally true (01 §3).

## Changelog

**paste/**
1. `paste/02` survey badge: "7 questions · ~60 sec" → "5 quick taps · ~30 sec". It now matches `paste/11` and 04.
2. `paste/15b` placeholder: "Our booking calendar is opening shortly…" → "Loading the calendar… tap here to pick a time" with the Calendly link, as in `paste/15`. The strategy call is active.

**01-pages-audit.md**
3. C1, §4 show-rate item 1, §5.1: Zoom capacity "likely cap / verify" → "verified OK (Webinars 500)".
4. H1 and §6 table: `paste/15` (no gate) is now the default and 15b is the not-recommended alternative, per 04 §3. Added a §6 row for `paste/20` → /replay.
5. §5.3 survey: rewritten to match 04 §2:
   - delete the time and location slides
   - delete phone and SMS consent instead of only unticking Required
   - keep Email prefilled; sticky contact is ON
   - $2K+ and not "Just exploring" routing is the rule, not optional; /starter-kit is the default
6. N2: replaced the suggestion to cut "What best describes you" with the 04 decision (5 taps; time and location removed).
7. N3: the replay is confirmed (48h, until Fri Dec 11 10PM ET). Removed "live-only bonus" from the suggested FAQ text.
8. N5: "consider blocking class time" → already blocked; Calendly is active.
8a. §4 reminder cadence: "10 min before" / "+5 min" → "15 min before" / "+10 min", with a pointer to 03's master timing table.

**02-ghl-integration-audit.md**
8b. B3: "write the FC1 messages from section 4" → from `03-messaging-playbook.md` §2.
9. B2 and §4 conventions: custom value `class_date` (not in the GHL list) → existing `class_time`.
10. §3 table: `{{ custom_values.class_join_link }}` → `{{custom_values.class_join_link}}`.
11. §4 now states that 03 wins on copy and timing.
12. FC1 steps 3–9 now point to the 03 message IDs and 03 timing:
    - Tue 7PM SMS / 8PM email
    - 15-min SMS at 7:45, not 7:50
    - added the 8:10 PM "+10" step
    - no-show split uses `clicked-live` OR `attended-live`
    - replay reminders Thu 11AM/12PM and Fri 3PM/4PM, not Fri 10AM/7PM
    - removed the inline SMS that had no brand prefix and used `class_date`
13. FC1 and FC2 triggers now filter by form/survey id. 04 renames both from "Nov 18" to "Weekly Class".
14. FC2:
    - `fc-call-path` now needs $2K+ **and** not "Just exploring for now"; everything else gets `fc-starter-path` (04 §2)
    - call nudge after 1 hour, not 2, using 03 BC-01/BC-02
    - the 30-min abandon step now tags `survey-abandoned` and sends the plain survey nudge FC2-01/02
    - the Starter Kit link moved to the next-day FC2-03 (marketing consent), per 03
15. FC3 tags: `buyer-starter-kit` / `buyer-prompt-pack` → `bought-starter-kit` / `bought-prompt-pack`.
16. FC4: Calendly Workflows already send the 24h/1h reminders (04 §4), so the duplicate GHL reminders were removed.
17. R1:
    - fix now uses the 04 routing and a /starter-kit default redirect (was /youre-in)
    - path map no longer mentions the removed 2-question gate
    - buyers reach /youre-in through the Whop redirect (01 C6), not the dead in-page code
18. R2 and test checklist: `utm_campaign=fc-dec9` → `dec9`. Hidden fields are the four `utm_*` fields from 04 §1, with a pointer to `07-tracked-links.md`.
19. R4, R8, §3 table: added notes that 04 deletes survey T&C, makes first name Required, and cuts the survey to 5 taps.
20. Test checklist: added the "$5,000 or more + Just exploring" → /starter-kit case; the abandon test now expects `survey-abandoned`.

**03-messaging-playbook.md**
21. Research table, planning math, §6 tech checklist: the Zoom capacity blocker → "verified OK (Webinars 500)".
22. Tags: all 16 marked as existing in GHL ("New, suggested" removed); added `replay-watched`.
23. Custom values table: added `business_address` (used in the email footer).
24. The note on audit timing differences now says the audit points to this playbook.
25. FC1b-01 email: "2-minute seat setup" → "5 quick taps, about 30 seconds".
26. DM playbook: `?src=ig-story-[account]` links (not captured by any form field) → the per-account `utm_*` + `utm_term=dm` links from `07-tracked-links.md`. "quick 7-question setup" → "quick 5-tap setup".
27. Run-of-show Q&A: /book-call pointer limited to $2K+ people who are not "just exploring".

**04-forms-optimization.md**
28. §5 row 1: "Publish FC1 workflows + fix Zoom capacity / room caps at 100" → "Publish FC1 workflows (Zoom capacity verified OK: Webinars 500)".

## Dec 8: phone walkthrough fixes (see `10-funnel-polish.md`)

29. `paste/01` header: preconnects for the form, survey and calendar servers; prefetch of the next page (`/` → `/seat-setup`, `/seat-setup` → `/book-call` and `/starter-kit`); remembers name, email and phone from the registration form for later prefill.
30. `paste/10` home: date pill stays on one line on phones; tighter subheadline.
31. `paste/11` survey page: instant loader, high-priority survey load, embed script no longer blocks the page.
32. `paste/15` book-call: Calendly prefilled (name, email, phone, tested on the real event), opens as a direct iframe (no widget script wait), branded loader instead of the blank box, auto height, personalized headline, new pill, copy and check row. Calendly's details step still shows the account logo: a Calendly Branding setting, see `10` §Calendly.
33. `04` survey Q4: question text and first option reworded; routing labels unchanged.
