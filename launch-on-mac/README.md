# Start the GHL launch runbook on Karl's Mac

The runbook work (GHL workflows, forms, survey, page code) needs Claude in Chrome,
which only exists on the Mac. Cloud sessions can't do it.

## Steps (on the Mac)

1. Get these files onto the Mac:
   ```bash
   cd ~/networkbuild && git clone -b claude/determined-goodall-uvbt2z https://github.com/bestgoat3/affiliate-launchpad-os.git alos-launch
   ```
   (Already cloned? `git fetch origin claude/determined-goodall-uvbt2z && git checkout claude/determined-goodall-uvbt2z`.)
2. Run the starter. It checks the runbook files, copies the prompt to
   `~/networkbuild/launch-src/launch/00-START-PROMPT.md`, and opens Claude Code with Chrome and the prompt:
   ```bash
   bash ~/networkbuild/alos-launch/launch-on-mac/start-on-mac.sh
   ```
3. In the session, type `/chrome` and confirm the extension is connected.

**Desktop app instead of the terminal:** open a new *local* session in the `networkbuild` folder with
Claude in Chrome on, and paste the contents of `START-PROMPT.md`.

## Inputs Karl will be asked for (have them ready)
- Skool join URL (for the /join redirect)
- Whop delivery links (for the buyer email)
- OK on the class-only bonus (default: approved as written in 03-messaging-playbook.md)

Result: `~/networkbuild/launch-src/launch/08-done-log.md` + one push notification.
