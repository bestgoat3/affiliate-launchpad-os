# Noblevant creator network

White-label creator affiliate network on top of an AdsByMoney publisher account. Partners get tracked links on our domain; AdsByMoney sees normal clicks with `s1/s2/s3` sub-IDs; every conversion is tied to the exact partner, link, and source; partners only ever see their net share.

## Run it on a laptop (no accounts needed)

```bash
cd network
npm install
cp config/private.example.json config/private.json   # paste your AdsByMoney /pr/ links + booking URL
OWNER_EMAIL=you@noblevant.com OWNER_PASSWORD='choose-a-long-one-1' npm run seed   # owner login + demo data
npm run build && POSTBACK_TOKEN=dev-token npm start                            # http://localhost:3100
```

- Landing page: `/` · Apply: `/apply` · Partner app: `/app` · Admin: `/admin` (log in at `/login`)
- Demo partner: `demo-jordan@demo.invalid` / `demo-password-123`
- Data lives in `network/data/` (embedded Postgres). Stop the server with Ctrl+C so it closes cleanly.

## Checks

```bash
npm run typecheck && npm test          # 45 unit/integration tests incl. RLS, money math, vetting, tracking
npm run e2e                            # browser flow against a running server (needs Playwright + Chromium)
```

## Production

Set `DATABASE_URL` (any Postgres), `APP_URL`, `LINK_BASE`, `POSTBACK_TOKEN`, `CRON_SECRET`, `IP_HASH_SALT`, `RESEND_API_KEY`, then deploy (Vercel works as-is; `vercel.json` has the crons). See `../HANDOVER.md`.
