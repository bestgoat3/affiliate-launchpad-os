#!/usr/bin/env bash
# Starts the GHL launch-runbook session on Karl's Mac with Claude in Chrome.
# Usage:  bash start-on-mac.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
LAUNCH="$HOME/networkbuild/launch-src/launch"
PROMPT_SRC="$HERE/START-PROMPT.md"
PROMPT_DST="$LAUNCH/00-START-PROMPT.md"

fail() { echo "STOP: $*" >&2; exit 1; }

# 1. Runbook files present?
[ -d "$LAUNCH" ] || fail "missing $LAUNCH"
for f in 01-pages-audit.md 02-ghl-integration-audit.md 03-messaging-playbook.md \
         04-forms-optimization.md 05-karl-runbook.md 06-qa-changelog.md 07-tracked-links.md; do
  [ -f "$LAUNCH/$f" ] || fail "missing $LAUNCH/$f"
done
n=$(ls "$LAUNCH"/paste/*.html 2>/dev/null | wc -l | tr -d ' ')
echo "OK  runbook files found; paste/ has $n HTML files (expected 10)"
lines=$(wc -l < "$LAUNCH/05-karl-runbook.md" | tr -d ' ')
echo "OK  05-karl-runbook.md has $lines lines (expected 1102)"

# 2. Claude Code installed?
command -v claude >/dev/null || fail "Claude Code CLI not found. Install it, or start a local session in the Claude desktop app instead and paste $PROMPT_DST"
echo "OK  $(claude --version 2>/dev/null || echo claude found)"

# 3. Put the prompt next to the runbook
cp "$PROMPT_SRC" "$PROMPT_DST"
echo "OK  prompt saved to $PROMPT_DST"

cat <<MSG

Before it runs:
  - Chrome is open, Claude in Chrome extension installed and signed in
  - GHL logged in (location REQwBsCwXqc6VaIckc83)
  - Once the session opens, type /chrome to check the extension shows as connected.
    If it is not connected, fix that first, then paste the prompt again.

Starting Claude Code with Chrome in ~/networkbuild ...
MSG

cd "$HOME/networkbuild"
exec claude --chrome "$(cat "$PROMPT_DST")"
