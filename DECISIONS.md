# Decisions

One line each: what we chose and why.

## Stack
- **Next.js 15 (App Router) + TypeScript + Tailwind**: one app for landing page, partner app, admin, API, and redirect; deploys to Vercel as-is.
- **Postgres via two drivers**: embedded PGlite (real Postgres in WASM, stored in `network/data`) when `DATABASE_URL` is unset, `pg` when it is set. Runs on a laptop with zero accounts and moves to Supabase/Neon/Railway by setting one variable.
- **Own auth instead of Supabase Auth**: scrypt passwords + DB sessions + optional Google OAuth. No third-party account needed to run, and invite-only signup is enforced in our own code path (`acceptInvite` is the only way to create a partner).
- **RLS in Postgres, not just the UI**: partner reads run as role `app_partner` with `app.partner_id` set; row policies isolate partners, column grants hide gross/cut/platform amounts, and offers come through `partner_offer_catalog()` which returns net only. Tested in `tests/ledger.test.ts` and `tests/partner-pages.test.ts`.
- **Money in integer cents, rates in basis points**: platform amount rounded half-up, partner gets the exact remainder, so platform + partner = gross always.
- **Rate saved on every ledger row**: changing a partner's cut never rewrites history.
- **Reversals as negative rows**: unpaid reversals cancel; paid-then-reversed clawbacks net off the next payout.
- **Resend for email, logged when no key**: every email is stored and previewable in Admin → Emails, so every flow is testable offline.
- **In-memory rate limiting**: fine for one instance; swap for Upstash when running multiple instances (BACKLOG).
- **Server-rendered pages + server actions**: minimal client JS (simulator, example dashboard, copy buttons, Calendly listener), which is good for mobile Lighthouse.

## AdsByMoney integration (from the live dashboard, see research/adsbymoney.md)
- **Sub-IDs `s1/s2/s3`**: `s1 = click_id` (UUID), `s2 = partner slug`, `s3 = sub-link`. Template is a setting.
- **Postback = "Payable Event", global scope**: AdsByMoney has no status macro and may post the same `{transaction_id}` several times; `{amount}` is treated as the latest total (overwrite), `0` = reversal. New conversions start `pending` (setting) and are approved when the monthly invoice confirms.
- **CSV fallback**: the SubID report export (S1/S2/S3/Earnings) is imported and reconciled per click and per partner.
- **Offers = AdsByMoney campaigns**: all 27 seeded; only offers with a pasted opaque `/pr/` link are visible. Only Business Registration's payout ($700) is confirmed; the rest are marked estimates and never shown publicly.
- **EPC ranges**: AdsByMoney's "Est. EPC Range" is stored gross and shown to partners net of their cut, only inside the dashboard.

## Brand and privacy
- **Brand: Noblevant** (chosen by the owner from research/naming.md). Lives in one setting; the logo monogram, favicon, emails, and legal pages are all generated from it.
- **The owner is never the public face**: legal operator = `legal_entity` setting (default "Noblevant Partners"), sender = "Noblevant Partnerships", sign-off "The Noblevant team". The owner's name appears only inside /admin.
- **Destination-URL leak guard**: offer links containing the owner's name tokens, or AdsByMoney personal `/lp/.../lp/` pages, are blocked on save unless confirmed. Tokens live in gitignored `config/private.json`.
- **Real tracking links, booking URL, and earnings figures are never committed**: they load from `config/private.json` / env.

## Product
- **Booking works without paid Calendly webhooks**: the embed's `calendly.event_scheduled` message is posted to `/api/applications/{id}/booked` (authorized by the application's resume token). The webhook route stays as the upgrade path.
- **Score is advice, never an auto-reject.**
- **Payout and tax steps use hosted provider links** (`PAYOUT_ONBOARDING_URL`, `TAX_FORM_URL`); we store only a status flag, never bank or tax numbers.
- **Estimates never on the public site**: landing page and simulator use confirmed payouts only (net of 30%); the simulator defaults to a realistic 2% conversion rate.
- **Bridge pages** (`/o/{offer}/{partner}`) send clicks through a `bridge` sub-link so partners can compare them against direct links.
