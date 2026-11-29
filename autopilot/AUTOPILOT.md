# Autopilot runbook

This is the standing instruction for the daily session. Follow it top to bottom. The owner is only needed for the steps under "Needs the owner".

## Daily loop

1. **Learn.** Read `metrics.csv`. For each `hook_type` and `theme`, compute link clicks per 1,000 views and keyword comments per 1,000 views over the last 14 days. Rank them. With fewer than 5 posts per group, treat the ranking as noise and keep testing evenly.
2. **Plan.** Write 3 new posts in `queue/` as JSON (same shape as the existing files). Two use the best-ranked hook type; one tests something new (a different hook type, theme, keyword or topic). Never reuse a hook verbatim.
3. **Check.** Run `node lint.mjs queue/<new files>`. Fix every failure by rewriting the post, never by loosening `rules.json`.
4. **Render.** Run `node render.mjs queue/<new files>`. Look at the first and last slide of each before going on.
5. **Publish.** Use whichever adapter is connected (see Status). If none is, save the rendered folders to the owner's Drive and stop.
6. **Record.** Append one row per post per platform to `metrics.csv`, and fill in yesterday's numbers from whatever analytics source is connected.
7. **Report weekly (Mondays).** One short note: views, clicks, accounts opened, paid deposits, the best and worst hook type, and what next week tests. Flag any post whose clicks are high but account opens are near zero; that traffic pattern gets affiliates removed.

## Content rules (from the research in `reports/`)

- The offer is a checking account. Never present it as a loan, funding or credit repair.
- Every factual claim must appear in the affiliate programme's approved wording. `claims_to_verify` in each post lists what still needs checking.
- Disclosure goes in the first line of the caption, on the last slide and in the DM. `lint.mjs` enforces this.
- Every post is original. No reposts, no duplicate uploads across accounts, one account per platform.
- Hook types to rotate: mistake, number, curiosity, contrarian, comparison.
- Judge formats on clicks and paid deposits per 1,000 views, not on views.

## Status

| Piece | State |
|---|---|
| Post writer, compliance check, renderer | Working |
| First week of posts (`queue/w1-*.json`) | Rendered; `{{LINK}}` placeholder not yet replaced |
| Publishing adapter | Not connected |
| DM automation | Not connected |
| Analytics import | Not connected |
| Daily schedule | Off until a publishing adapter is connected |

## Needs the owner

1. The tracked affiliate link, and the programme's rules on claims and traffic sources.
2. An Instagram professional account and Facebook Page, connected once to a publishing route.
3. A comment-keyword DM tool connected to that Instagram account.
4. Approval of the first rendered batch.
