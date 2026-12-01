#!/bin/bash
# Compose + publish every recorded variant of a script.
#   bash video/compose.sh <rules-30s|platform-tour> [extra compose.cjs flags]
# Writes public/media/<out>.mp4 (1080p), <out>-720.mp4, <out>.vtt, <out>.jpg for each viewport variant.
set -euo pipefail
cd "$(dirname "$0")"
ID="${1:?usage: compose.sh <script-id> [--burn]}"; shift || true
for OUT in $(node -e 'for (const v of require("./scripts/"+process.argv[1]+".json").viewports) console.log(v.out)' "$ID"); do
  if [ ! -f "out/$OUT/raw.webm" ]; then echo "skip $OUT (not recorded)"; continue; fi
  node compose.cjs "$OUT" --publish "$@"
done
