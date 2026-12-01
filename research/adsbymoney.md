# AdsByMoney teardown

Studied through Karl's own logged-in session (Chrome on his Mac, read-only). No settings were saved, nothing exported, no tracking links clicked. Earnings figures are kept out of git in `research/private/adsbymoney-earnings.md`.

## Flags at the top
1. **Sub-affiliate terms not confirmed.** Karl chose not to ask the account team. Their terms (moneygroup.pr/terms) still apply. Mitigation built in: all creator traffic uses Karl's normal links, FTC disclosure required, incentivized traffic banned, fraud flags + auto-pause.
2. **No conversion count in the main dashboard.** It shows Clicks, RPC (revenue per click), Earnings. Conversions come through the postback (one event per payable event) or are inferred from earnings.
3. **Postbacks have no status macro.** Reversals/adjustments arrive as another postback with the same `{transaction_id}` and a new `{amount}` (overwrite semantics) or a `{delta_amount}`.
4. **Exports are emailed**, not downloaded. Fine for monthly reconciliation, not for live sync. Live sync = postback.
5. **Payment** is monthly by invoice (Karl invoices; ~net 45). Adjustments are shown separately from earnings.

## Dashboard map
| Section | What it does |
|---|---|
| Performance (`/admin/publisher_campaigns`) | Default view. Headline tiles: Earnings, Adjustments, Clicks, RPC. Chart with Daily/Weekly/Monthly grouping and metric toggle (Earnings, Clicks, RPC), "Compare" to previous period, average daily earnings. Date picker: Today, Yesterday, Last 3/7/14/30 Days, This Month, Last Month, Last 3 Month, Last 12 Month, Custom Range (default Last 3 Days). |
| Primary Dimension | Campaign · Content Unit · Landing Page · SubID · Company. Each is a sortable table (Clicks, RPC, Earnings; Campaign view adds Status and Est. EPC Range). Filters: campaign, status (Active/Disabled), content unit, S1/S2/S3. 25/50/100 rows. |
| Export CSV | Modal; report is **emailed** "in a few minutes". Levels: Page, Campaign, SubID, Company. |
| Custom Reports | Saved reports list (Name, Owner, Visibility, Date Range, Created). Karl has none. |
| Event Postbacks (under "More") | Postback configs (Scope, Event Type, Template, Status). Karl has none configured. |
| Footer | About, Contact, Privacy, Terms → moneygroup.pr |

There is **no link builder and no offer/creative library** in the dashboard. Links come from the account team (Karl's Drive doc "All Affiliate Links").

## Tracking links
- Two link types:
  - **`/pr/{12-char token}`** short links on `secure.money.com` — direct-to-brand or to a landing page (e.g. ZenBusiness Direct Link, ADP Direct Link).
  - **Personal landing pages** on Money.com: `/lp/{vertical}/lp/best-{vertical}-{publisher-slug}` — "Top 10" comparison pages; the visitor picks a company and that company's payout is credited.
- **Sub-IDs: three slots, URL params `s1`, `s2`, `s3`** ("the value your system sends via the parameter s1 to our landing page"). They appear as S1/S2/S3 columns in the SubID report and as `{s1}` `{s2}` `{s3}` in postbacks. All of Karl's historical traffic shows `NULL` in all three — nothing uses them yet.
- Our mapping: `s1 = click_id` (UUID, 36 chars), `s2 = partner slug`, `s3 = sub-link slug`. Length/char limits not documented; UUID + slugs are URL-safe. **Must verify with one real test click** that s1–s3 survive the `/pr/` redirect.

## Event Postbacks (live sync)
- Scope: Global, Campaign, or Content Unit. Event type: **Payable Event**. (A click-stream postback also exists: fires 30–60 min after a click, no value, "traffic optimization signal only".)
- HTTP: GET or POST. Optional JSON POST body template and default headers (e.g. `{"Authorization":"Bearer TOKEN"}`).
- Macros: `{s1}` `{s2}` `{s3}` `{transaction_id}` `{amount}` `{delta_amount}` `{cpc}` `{event_time}` (unix seconds) `{content_unit_name}`.
- Multiple postbacks per `{transaction_id}` are possible (several payable stages, reverts). Dedupe on `transaction_id`; `{amount}` = latest total.
- **Our template** (Global scope, GET):
  `https://{app}/api/postback?token=SECRET&click_id={s1}&partner={s2}&sub={s3}&txid={transaction_id}&amount={amount}&event_time={event_time}&cu={content_unit_name}`

## Campaigns (offers) — all Active, with ABM's "Est. EPC Range"
| Campaign | Est. EPC |
|---|---|
| Tax Relief | $14–18 |
| Debt Relief | $11–14 |
| Student Loans | $10–12 |
| Business Checking Accounts | $9–12 |
| Business Insurance | $8–12 |
| Homeowners Insurance | $8–12 |
| Life Insurance | $8–12 |
| Pet Insurance | $8–12 |
| HELOC | $8–12 |
| Gold IRAs | $6–8 |
| IRAs | $6–7 |
| Online Stock Brokers | $5–8 |
| Mortgage Purchase | $5–8 |
| Business Registration Services (2 campaigns; one = ZenBusiness Direct Link) | $4–6 |
| High-Yield Savings Accounts | $3–6 |
| Personal Loans | $3–6 |
| Travel Insurance | $3–6 |
| Checking Accounts | $2–4 |
| Bad Credit Loans | $2–4 |
| ID Theft | $2–3 |
| Last Will & Testament Software | $2–3 |
| CDs | $1–2 |
| Car Insurance | $0.50–20 |
| Budgeting Apps, Payroll Software (ADP Direct Link) | listed, no EPC shown |

Advertisers ("companies") behind the campaigns include ZenBusiness, SoFi, American Express HYSA, Barclays, Mercury, Found, Freedom Debt Relief, National Debt Relief, Priority/Optima/Anthem/Five Star/BC Tax relief firms, Advantage Gold, American Hartford Gold, Public, Acorns, The Hartford, GEICO, Progressive, Allstate, Corebridge, Ethos (rev share), ADP. Several are Disabled — offers can switch off without notice.

**Insight:** EPC ranges are averages across all publishers. Karl's own RPC on Business Registration (ZenBusiness) is far above the listed $4–6, so the listed EPC undersells it. Our offer cards show **net EPC** (70% of the range) as a guide plus our own measured EPC once data exists.

## Weaknesses we fix
1. No conversion counts or conversion rate on the main dashboard → we show conversions, CVR, EPC everywhere.
2. Default range is 3 days, filters reset per session → we remember range and show period comparison by default.
3. Exports only by email → instant CSV download.
4. No link builder, QR, or sub-link labels → full link builder.
5. No offer details, rules, hooks, creatives → offer marketplace with what counts, rules, hooks.
6. Sub-IDs exist but no UI to use them → automatic on every partner link.
7. Disabled advertisers disappear silently → status change alerts.
8. Reporting lags ~1 day and late conversions show up later (seen in Nov emails) → "last synced" everywhere, and a pending → approved lifecycle with reconciliation.
9. No mobile-friendly view → mobile-first dashboards.
10. Adjustments shown separately with tiny notes → ledger adjustment rows with reasons.

## Legal / disclosure categories to carry over
Advertiser disclosure, privacy policy, terms of use (Money Group LLC, moneygroup.pr), "not financial advice", affiliate compensation disclosure. Our legal pages cover each, written fresh.
