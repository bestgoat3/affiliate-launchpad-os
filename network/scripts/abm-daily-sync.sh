#!/bin/zsh
# Daily AdsByMoney -> Noblevant revenue sync (runs on the owner's Mac via launchd, 6:15am local).
# Reads yesterday's and the day before's SubID report from the logged-in AdsByMoney tab in Chrome
# (read-only GET, no password involved) and posts it to the platform, which matches revenue to the cent.
#
# Needs: Chrome open with an adsbymoney.com tab logged in, and Chrome > View > Developer >
# "Allow JavaScript from Apple Events" turned on. Token in ~/networkbuild/.abm_sync_token (chmod 600).
set -u
DIR="${0:A:h}"
APP_URL="${NOBLEVANT_URL:-https://noblevant.com}"
TOKEN_FILE="$HOME/networkbuild/.abm_sync_token"
TOPIC_FILE="$HOME/networkbuild/abm/ntfy_topic"
LOG="$HOME/networkbuild/abm/sync.log"
mkdir -p "${LOG:h}"
log() { print -r -- "$(date '+%Y-%m-%d %H:%M:%S') $*" >> "$LOG"; }
alert() {
  log "ALERT: $1"
  [[ -f "$TOPIC_FILE" ]] && curl -s -m 15 -H "Title: Noblevant sync needs you" -d "$1" "https://ntfy.sh/$(cat "$TOPIC_FILE")" >/dev/null
}

[[ -f "$TOKEN_FILE" ]] || { alert "Sync token missing on the Mac ($TOKEN_FILE)."; exit 1; }
TOKEN="$(cat "$TOKEN_FILE")"

# Run JS in the AdsByMoney tab; prints NO_TAB / NO_CHROME when unavailable.
abm_js() {
  osascript - "$1" <<'AS' 2>&1
on run argv
  if application "Google Chrome" is not running then return "NO_CHROME"
  tell application "Google Chrome"
    repeat with w in windows
      repeat with t in tabs of w
        if URL of t contains "adsbymoney.com" then return (execute t javascript (item 1 of argv))
      end repeat
    end repeat
  end tell
  return "NO_TAB"
end run
AS
}

TEMPLATE="$(cat "$DIR/abm-report.js")"
ok=0
# Dates: arguments (YYYY-MM-DD ...) for backfill, otherwise yesterday and the day before.
if (( $# > 0 )); then DATES=("$@"); else DATES=("$(date -v-1d +%F)" "$(date -v-2d +%F)"); fi
for D in "${DATES[@]}"; do
  started="$(abm_js "${TEMPLATE//__DATE__/$D}")"
  case "$started" in
    NO_CHROME) alert "Chrome is closed on the Mac. Open Chrome with AdsByMoney logged in so revenue can sync."; exit 1;;
    NO_TAB) alert "AdsByMoney tab not open. Open adsbymoney.com in Chrome and log in once."; exit 1;;
    *"JavaScript through AppleScript is turned off"*) alert "In Chrome: View > Developer > Allow JavaScript from Apple Events (needed for the daily sync)."; exit 1;;
  esac
  result="PENDING"
  for i in {1..45}; do
    result="$(abm_js "window.__abmSync && window.__abmSync['$D']")"
    [[ "$result" != "PENDING" && "$result" != "missing value" && -n "$result" ]] && break
    sleep 2
  done
  if [[ "$result" == *'"error":"logged_out"'* ]]; then
    alert "AdsByMoney logged out — log in once in Chrome so revenue keeps syncing."; exit 1
  fi
  if [[ "$result" == *'"error"'* || "$result" == "PENDING" ]]; then
    alert "AdsByMoney report for $D could not be read: ${result:0:160}"; continue
  fi
  resp="$(curl -s -m 60 -X POST "$APP_URL/api/sync/abm" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' --data-binary "$result")"
  log "$D -> ${resp:0:300}"
  if [[ "$resp" == *'"matched":true'* ]]; then ok=$((ok + 1)); else alert "Revenue for $D did not match AdsByMoney. Check Admin > Sync. ${resp:0:160}"; fi
done
log "done ($ok days matched)"
