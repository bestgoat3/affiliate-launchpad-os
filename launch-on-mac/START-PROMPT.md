Preflight (do this before anything else, and stop if any check fails):
1. Confirm you are running on Karl's Mac (not a cloud session) and that Claude in Chrome tools (mcp__claude-in-chrome__*) are available. If they are not, stop and tell Karl to run /chrome and connect the extension. Do not try to drive Chrome any other way.
2. List Chrome tabs, open one NEW background tab, and confirm GHL loads logged in at location REQwBsCwXqc6VaIckc83. If it shows a login or 2FA screen, send Karl a push notification and wait.
3. Confirm ~/networkbuild/launch-src/launch/ has 01- to 07- .md files, 05-karl-runbook.md is about 1102 lines, and paste/ has 10 .html files. If not, stop and say what is missing.
4. Save this prompt as ~/networkbuild/launch-src/launch/00-START-PROMPT.md if it is not there already.

Use Claude in Chrome to carry out the GoHighLevel launch runbook for Karl's free class (Wed Dec 9 2026, 8PM ET) in a BACKGROUND Chrome tab. Karl is logged in to GHL (location REQwBsCwXqc6VaIckc83) in his Chrome. He asked for the work to be done for him, with a ping only when it's truly unavoidable.

Read first, in this order:
1. ~/networkbuild/launch-src/launch/05-karl-runbook.md: the step-by-step plan. Follow its block order A to I (A0 Wait-setting test first) and its default for every decision.
2. Its source files in the same folder: 01-pages-audit.md, 02-ghl-integration-audit.md, 03-messaging-playbook.md, 04-forms-optimization.md (04 wins on forms, survey and routing), 06-qa-changelog.md, 07-tracked-links.md, and paste/*.html (the exact code to paste).

Rules:
- Work in a new background tab and don't steal focus.
- Do every builder step yourself: workflows FC1 and FC2 (then publish), survey edits, registration form, sitewide header/footer code, page custom code, the /replay step from paste/20-replay-page.html, SEO titles, and the remaining workflows.
- Already done, so don't redo: Calendly strategy call reactivated, Zoom verified, all custom values and tags created.
- Before publishing a workflow, re-read every message in it. Check the dates (Dec 9, 8PM ET), the links and the merge fields, and make sure nothing says Nov 18, Tuesday or YouTube. (A cloud pre-check found those words in paste/ only in safe places: the date-rewrite script in 01-global-HEAD, the old funnel name in a comment, and the video-URL parser in 20-replay-page. Those are fine to paste as-is.)
- The only messages you send are tests to Karl's own contact (Block I). Bulk-add the 29 earlier registrants to FC1 only after the Block I test passes, exactly as the runbook says.
- Stop and send Karl a push notification only for: a login or 2FA, a payment or card, or one of these inputs he must supply: the Skool join URL for the /join redirect; the Whop delivery links for the buyer email; approval of the class-only bonus (default: approved as written in 03). Skip any step that's blocked on those, keep going with the rest, and list what's waiting at the end.
- If a step fails twice, write it down, skip it and keep going.
- When done, write ~/networkbuild/launch-src/launch/08-done-log.md, marking each runbook step done, skipped (with the reason) or waiting on Karl. Then send one push notification with the summary.

Background:
This session runs on Karl's Mac with the Claude in Chrome extension connected. Earlier cloud sessions could not do this work because they had no Claude in Chrome tools. The GHL API can't edit workflows, forms, surveys or funnel pages, so that work happens in the browser. The runbook files were confirmed at ~/networkbuild/launch-src/launch/ (05-karl-runbook.md is 1102 lines; paste/ has 10 HTML files).
