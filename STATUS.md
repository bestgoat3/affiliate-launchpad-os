# Status

**Working now (verified):**
- Tracking redirect `/go/{partner}/{offer}[/{sub}]` and short links `/l/{code}`: 4–24 ms locally, `s1/s2/s3` appended, open-redirect safe, async click log, bot/duplicate/flood flags, neutral page for paused/removed partners or offers with no link.
- Postback endpoint with AdsByMoney overwrite semantics, CSV import + reconciliation, manual entry, batch approval.
- Commission ledger (cents, bps, overrides, reversals, clawbacks, adjustments) and payouts.
- Vetting: 5-step apply with partial save, auto-score + flags, Calendly embed booking (works without webhooks), board/table/bulk, approve/waitlist/decline/info, invites (one-time, email-locked, 7-day, resend/revoke), invite-only accounts, 6-step onboarding that locks links until done.
- Partner app: earnings by period and status, stats by offer/link/source/device/OS/country/hour, offers with net payout + net EPC, link builder + QR, insights, tiers, goal, streak, notifications, opt-in leaderboard.
- Admin: totals with period comparison, profit split 25/30, leaderboard, offers, live feed, partner drill-down + management, offer editor with name-leak guard, payouts + CSV, sync health, emails + template editor, settings, audit log, demo seed/wipe.
- Landing page, legal pages, bridge pages, brand Noblevant.
- Tests: 45 vitest tests pass; typecheck clean; `next build` passes; browser e2e (apply → approve → invite → onboarding → links) passes with zero console errors.

**Needs the owner:** see BACKLOG.md (deploy, DNS, Resend, postback config in AdsByMoney, payments provider).
