# Handover: running Noblevant

Everything here is in the admin at `/admin` (log in at `/login`).

## 1. Turn on an offer
1. In AdsByMoney, copy the campaign's **opaque tracking link** (`https://secure.money.com/pr/...`). Do not use `/lp/...` landing pages: they contain your name.
2. Admin → **Offers** → Edit → paste it in *Destination*, set the gross payout, untick *estimate* once AdsByMoney confirms the rate, tick *Visible*. Save.
3. Partner links pick it up within 30 seconds. `s1/s2/s3` are added automatically.

## 2. Connect conversions (once)
1. Set `POSTBACK_TOKEN` in the server environment (random, long).
2. AdsByMoney → More → **Event Postbacks** → New: scope **Global**, event **Payable Event**, method GET, template from Admin → **Sync health** (copy button).
3. Test: click your own partner link, then watch Admin → Sync health → *Recent jobs*.
4. Backup path: AdsByMoney → Export CSV (SubID level) → Admin → Sync health → **Import**. It reconciles per click and per partner and flags gaps.

## 3. Approve a partner
1. Admin → **Applications** (board or table). Cards show score, reasons, flags, and call time.
2. Open the card → pick cut **25% / 30%** and tier → **Approve and send invite**. The invite email goes out immediately: a one-time link, locked to their email, valid 7 days. Resend or revoke under *Invites & codes*.
3. Know someone already? *Invites & codes* → **Add creator directly**. Fast-track links with codes are there too.
4. The cohort counter shows *X of N*. When full, approvals go to the waitlist unless you tick *Override cohort cap*. Change N in Settings.

## 4. Change a cut rate
Admin → **Partners** → open partner → **25% / 30%** (one click). Per-offer overrides are below it. Past conversions keep the rate they were earned at.

## 5. Run payouts
1. When AdsByMoney's monthly invoice is confirmed: Sync health → **Approve pending conversions** before that date.
2. Admin → **Payouts** → *Export owed (CSV)* → pay through your payments provider → **Mark paid** with the transfer reference.
3. Reversals after payment are deducted from the next payout automatically.

## 6. Read sync health
Admin → **Sync health**: last sync time, failed jobs, the fraud/quality queue (clear, or confirm and pause), unattributed conversions to assign, and reconciliation (enter AdsByMoney's totals for a period; any gap emails you).

## 7. Emails
Admin → **Emails**: every send is logged and previewable on mobile and desktop. Edit any template under *Templates* (with "Send me a test"). Real sending starts when `RESEND_API_KEY` is set and `noblevant.com` is verified in Resend.

## 8. Scheduled jobs
`/api/cron?job=hourly` (booking nudges, call reminders, invite reminders, welcome sequence, inactivity) and `/api/cron?job=daily` (owner digest, monthly statements on the 1st). On Vercel these run from `vercel.json`; set `CRON_SECRET`.

## 9. Demo mode
Admin → Overview → *Reseed demo* / *Wipe demo*. Demo data is flagged and never mixed into real totals.

## Inviting a creator (zero manual steps after the click)
1. Admin → Partners (or Applications → Invites & codes) → **Invite creator**: name + email, optional cut (25/30), tier, offer limits → **Send invite**.
2. They get a branded email from `Noblevant Partnerships <partners@noblevant.com>` (reply-to the same inbox) with **Start your onboarding** and the full step list. The one-time link is also shown once in admin to paste into a DM. Resend/revoke from the Invites table.
3. The link opens a guided profile (about you, platforms with followers/views — Instagram first, audience, experience and goals, photo). Answers autosave; the same link resumes. Anything they already told us on /apply is prefilled and skipped.
4. They create a login (password or Google), e-sign the agreement, pass the compliance check, confirm payout/tax on the hosted pages, and pick focus offers.
5. On finish: every offer they can access gets a main link + a "Profile page" sub-link, they receive a welcome email with their creator page and links, and you get an alert.
6. Admin → Applications → Invites & codes shows each creator's step and last activity; the partner page shows their full profile, platforms and photo.

## Scheduled jobs (built in)
The server runs its own scheduler (instrumentation.ts): hourly at :05 (nudges, invite reminders, conversion notifications once revenue posts, inactivity, "AdsByMoney report missing" alert) and daily at 07:00 Los Angeles (owner digest, monthly statements on the 1st, reconciliation check, housekeeping). Each run is claimed under a Postgres advisory lock with one row per period, so a second replica or an external `/api/cron` call can never double-send. Runs are listed in Admin → Sync → Recent jobs. `DISABLE_SCHEDULER=1` turns it off.

New or re-enabled offers automatically get default links for every active creator with access.
