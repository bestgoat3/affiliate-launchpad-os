# Backlog

Items not finished in this run, with rough estimates.

| Item | Why it matters | Est. |
|---|---|---|
| Deploy to production (Vercel + Postgres) and point `noblevant.com` / `go.noblevant.com` | Needs the owner's Vercel/DB accounts and DNS access | 45 min |
| Real click through a live partner link and confirm S1/S2/S3 in AdsByMoney reports | Needs production URL + postback configured | 15 min |
| Resend domain verification for noblevant.com (SPF/DKIM) | Emails currently log instead of send | 20 min |
| Stripe Connect (or Tipalti) hosted payout + tax onboarding, auto-filling `PAYOUT_ONBOARDING_URL` per partner | Today the step is a hosted-link placeholder + status flag | 3 h |
| Calendly: brand-named host account; optional `CALENDLY_API_TOKEN` for call times (enables 24h/1h reminders when booked via embed) | The host name shows on the booking page | 15 min |
| Upstash rate limiting | In-memory limiter is per instance | 30 min |
| Lighthouse 90+ verification on production (mobile) | Not measured in the sandbox; the page is server-rendered with ~107 kB JS | 30 min |
| Required 2FA for admin (TOTP) | Spec asks for it; `users.totp_secret` column exists | 2 h |
| Password reset flow (template exists) | Partners currently need the team to reset | 1 h |
| Sentry error monitoring + daily DB backups (provider snapshots in prod; `pg_dump` cron) | Ops hygiene | 45 min |
| Monthly challenges UI (table exists) and milestone animations beyond the banners | Motivation extras (cut-early list) | 3 h |
| Walkthrough script for a social media demo | Handover item 5 | 30 min |
| Reversal after a paid amount *adjustment*: claw back adjustments too (today the clawback covers the original commission row) | Rare edge case | 30 min |
