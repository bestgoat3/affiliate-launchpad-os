#!/bin/bash
# Per-scene voiceover from the scene narration.
#   macOS:  bash video/voice.sh <script-id> [voice]     (uses `say`; default "Ava (Premium)", falls back to "Samantha")
#   Linux:  uses espeak-ng if installed; otherwise writes nothing (compose.sh then makes a silent, captioned video).
# Output: video/out/<out>/voice/<scene-id>.wav for every viewport variant of the script.
set -euo pipefail
cd "$(dirname "$0")"
ID="${1:?usage: voice.sh <rules-30s|platform-tour> [voice]}"
VOICE="${2:-${VOICE:-Ava (Premium)}}"
RATE="${RATE:-182}"

if command -v say >/dev/null 2>&1; then
  if ! say -v '?' | grep -q "^${VOICE%% (*}"; then echo "voice '$VOICE' not installed, using Samantha (install premium voices in System Settings → Accessibility → Spoken Content)"; VOICE="Samantha"; fi
  ENGINE=say
elif command -v espeak-ng >/dev/null 2>&1; then ENGINE=espeak
else echo "No TTS engine (macOS say / espeak-ng). Skipping voice; compose.sh will render captions only."; exit 0; fi

node -e '
const s=require("./scripts/"+process.argv[1]+".json");
for (const vp of s.viewports) for (const sc of s.scenes) console.log([vp.out, sc.id, (sc.narration||"").replace(/\t|\n/g," ")].join("\t"));
' "$ID" | while IFS=$'\t' read -r OUT SID TEXT; do
  [ -z "$TEXT" ] && continue
  mkdir -p "out/$OUT/voice"
  dst="out/$OUT/voice/$SID.wav"
  if [ "$ENGINE" = say ]; then
    tmp="$(mktemp -t nvvoice).aiff"
    say -v "$VOICE" -r "$RATE" -o "$tmp" -- "$TEXT"
    ffmpeg -loglevel error -y -i "$tmp" -ar 48000 -ac 1 "$dst" && rm -f "$tmp"
  else
    espeak-ng -v en-us -s 165 -w "$dst" -- "$TEXT"
  fi
  echo "✓ $dst"
done
