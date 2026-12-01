#!/usr/bin/env bash
# Build, seed a throwaway PGlite DB, start a prod server, run the QA harness, stop the server.
# The app is snapshotted into an isolated work dir first so concurrent `next build`s in network/
# cannot swap .next under the running server.
# Usage (from anywhere): bash network/qa/run.sh   [PORT=3310] [LIGHTHOUSE=0] [QA_WORK=/tmp/qa-network]
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
PORT=${PORT:-3310}
WORK=${QA_WORK:-${TMPDIR:-/tmp}/qa-network-$PORT}
rm -rf "$WORK" && mkdir -p "$WORK"
tar -C "$SRC" --exclude=./node_modules --exclude=./.next --exclude=./data --exclude=./qa/out -cf - . | tar -C "$WORK" -xf -
ln -s "$SRC/node_modules" "$WORK/node_modules"
cd "$WORK"
npm run build > "$SRC/qa/build.log" 2>&1 || { tail -30 "$SRC/qa/build.log"; exit 1; }
PGLITE_DIR=data/qa OWNER_EMAIL=owner@example.com OWNER_PASSWORD=ownerpass123 npm run seed
# Launch via a wrapper so the command line does not match other workers' `pkill -f "next start"`,
# in its own session, and restart it if something else kills it mid-run.
cat > qa-serve.cjs <<'JS'
process.argv = [process.argv[0], 'next', 'start', '-p', process.argv[2]];
require('next/dist/bin/next');
JS
if curl -s -o /dev/null "http://localhost:$PORT/"; then echo "port $PORT already in use; stop that server or set PORT=" >&2; exit 1; fi
: > "$SRC/qa/server.log"
# Own process group (setsid) so cleanup kills the forked next-server child too.
PORT=$PORT SRC=$SRC setsid bash -c 'while true; do PGLITE_DIR=data/qa POSTBACK_TOKEN=t APP_URL=http://localhost:$PORT node qa-serve.cjs "$PORT" >> "$SRC/qa/server.log" 2>&1; echo "[run.sh] server exited, restarting" >> "$SRC/qa/server.log"; sleep 1; done' &
SRV=$!
trap 'kill -TERM -- -$SRV 2>/dev/null || true' EXIT
for i in $(seq 1 60); do curl -sf -o /dev/null "http://localhost:$PORT/" && break; sleep 1; done
BASE_URL=http://localhost:$PORT QA_OUT="$SRC/qa/out" node "$SRC/qa/harness.cjs"
