# Claude Code for High-Volume Batch Video Editing, and QC Design for Fully Automated Edits

Research date: 2026-12-06. Network note: ffmpeg.org and arxiv.org could not be fetched from this research environment (blocked hosts), so ffmpeg filter details and arXiv figures come from search-result snippets or mirrors, as flagged inline.

## Q1. Which Claude Code features fit "Claude builds a script once, then the script runs batches" vs "Claude in the loop per video"?

### Takeaway
The official docs point to a clear split. Use the interactive session (with CLAUDE.md, skills, and hooks) to build and harden a deterministic pipeline. Run the batches with no LLM in the per-video hot path, or at most a narrow, cheap `claude -p --bare` call per video that returns structured JSON. Scheduling features (/loop, Desktop scheduled tasks, cloud tasks) suit supervising and triaging the queue. They are not throughput engines: Desktop tasks only fire while the Mac is awake and the app is open, and cloud tasks get a fresh clone with no access to local files.

### Cited Findings
**Headless mode / Agent SDK (the "Claude per video" option)**
- `claude -p` runs Claude Code non-interactively. It exits 0 on success and non-zero on failure, so scripts can branch on the exit status. The Agent SDK exposes "the same tools, agent loop, and context management that power Claude Code" as a CLI, as Python, or as TypeScript. — [Run Claude Code programmatically](https://code.claude.com/docs/en/headless)
- `--bare` skips auto-discovery of hooks, skills, subagents, MCP servers, auto memory, and CLAUDE.md to cut startup time. It is "the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p` in a future release." Bare mode requires `ANTHROPIC_API_KEY` (or `apiKeyHelper`) and does not use the subscription login. Context is passed explicitly with `--append-system-prompt-file`, `--settings`, `--mcp-config`, and `--agents`. — [Headless docs](https://code.claude.com/docs/en/headless)
- Warning: without `--bare`, `claude -p` runs a project's `.claude/settings.json` hooks and `.mcp.json` servers "even in a folder you've never trusted". — [Headless docs](https://code.claude.com/docs/en/headless)
- `--output-format json` with `--json-schema` returns schema-conforming output in a `structured_output` field. If the run ends without valid output (for example, Claude declined), the field is absent, so scripts must check for it. — [Headless docs](https://code.claude.com/docs/en/headless)
- JSON output includes `total_cost_usd` and a per-model cost breakdown. These are "client-side estimates" that can differ from the bill. `--max-budget-usd` caps a run. — [Headless docs](https://code.claude.com/docs/en/headless)
- Unattended runs: `--permission-mode auto|dontAsk|acceptEdits`, `--allowedTools "Bash(ffmpeg *),Read"` using permission rule syntax, and `--permission-prompts none`, which denies anything that would prompt instead of hanging (v2.1.259+). Since v2.1.302, `-p` runs start in Manual mode when no mode is set, so a call that needs approval is denied unless something approves it. — [Headless docs](https://code.claude.com/docs/en/headless)
- SIGTERM exits with code 143 and leaves the turn unfinished. Retryable API failures emit `system/api_retry` events (rate_limit, overloaded, etc.) in stream-json. A background subagent command over 10 minutes needs `BASH_DEFAULT_TIMEOUT_MS` and `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` raised. — [Headless docs](https://code.claude.com/docs/en/headless)
- `-p` and SDK sessions auto-compact at an "auto" window tuned per model ("compaction near 400K on a 1M model"). — [Headless docs](https://code.claude.com/docs/en/headless)
- Skills work in `-p` when the prompt starts with `/skill-name`. `/model` and `/effort` accept arguments in `-p`, for example `/model sonnet`. — [Headless docs](https://code.claude.com/docs/en/headless)

**Project memory, skills, hooks (for building the pipeline)**
- Keep CLAUDE.md short. It loads into every session and "every line in it takes a little of Claude's attention on every task." Its most useful line is the exact command that checks the work. — [Best practices](https://code.claude.com/docs/en/best-practices)
- Procedures belong in skills (`.claude/skills/<name>/SKILL.md`). Claude sees only the name and description until a skill is needed, so skills are "lighter on context than CLAUDE.md". For side-effecting workflows, set `disable-model-invocation: true` so the skill runs only when the user types `/name`. — [Best practices](https://code.claude.com/docs/en/best-practices)
- Instructions are either non-deterministic (prompt, CLAUDE.md, skills: "no guarantee that it'll follow your instructions") or deterministic (hooks, deny rules, managed settings: "Claude Code applies this every time"). "If something has to happen every time, make it a hook." — [Best practices](https://code.claude.com/docs/en/best-practices)
- "Give Claude a check to run": a pass/fail check lets Claude close the loop itself. A `Stop` hook that exits with code 2 sends Claude back to work until the check passes, capped at 8 consecutive blocks (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`). `/goal <condition>` has a separate model check after every turn, which helps "long background runs". — [Best practices](https://code.claude.com/docs/en/best-practices)
- Ask for evidence (the command run and its output). "For a session you weren't watching, it's also the only evidence you have." — [Best practices](https://code.claude.com/docs/en/best-practices)
- Model/effort: Opus 5.5 is the default, and "Sonnet costs less on routine work". Haiku suits subagents doing simple jobs. Raise `/effort high|xhigh` when correctness hinges on easily overlooked cases. — [Best practices](https://code.claude.com/docs/en/best-practices)
- Subagents cost tokens against the same usage. A fresh subagent can be slower because it must re-gather context. Ask for short summaries back. — [Best practices](https://code.claude.com/docs/en/best-practices)
- Write a SPEC.md, then "start a fresh session to build from it, so the build begins with a clean context and a written definition of done." — [Best practices](https://code.claude.com/docs/en/best-practices)

**Scheduling options**
- Comparison table: Cloud (machine need not be on, "no (fresh clone)" local file access, minimum interval 1 hour); Desktop (machine must be on, local files available, minimum 1 minute when Claude sets it, 1 hour in the forms); `/loop` (requires an open session, minimum 1 minute). — [Scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks)
- `/loop` tasks fire only while the session is running and idle, with no catch-up for missed fires. Recurring tasks expire after 30 days. A session holds up to 50 tasks. Jitter delays hourly or rarer tasks by up to 30 minutes. — [Scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks)
- Desktop local tasks run "only while the desktop app is running and your computer is awake. If your computer sleeps through a scheduled time, the run is skipped". A "Keep computer awake" setting exists, but closing the lid still sleeps the Mac. A missed run triggers one catch-up run for the most recent missed time. Runs can be skipped if "the previous run was still in progress". A run stalled on a permission prompt waits until someone answers it. — [Desktop scheduled tasks](https://code.claude.com/docs/en/desktop-scheduled-tasks)
- For reacting to events instead of polling, the docs point to Channels and the Monitor tool. Monitor "runs a background script and streams each output line back, which avoids polling". — [Scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks)

### Inferences
- The user's "60+ min per video with context filling up" is the expected failure mode of using an interactive agent as the renderer. The docs' own advice (fresh sessions per task, check commands, hooks for must-happen rules) points to Claude *writing* `pipeline.py` / `config.yaml` / tests once, then a plain shell or Python worker processing videos with no conversation context at all.
- Recommended split:
  1. **Build phase (interactive, Opus, high effort):** SPEC.md that defines a "done" edit; CLAUDE.md with only the test/QC commands; a `/process-video` skill; a Stop hook running the fixture test suite; `config.yaml` holding style rules (caption font, silence thresholds, padding, loudness target).
  2. **Run phase (no LLM, or a narrow LLM):** a launchd/fswatch-driven worker. If semantic judgment is needed per video (choosing a hook line, detecting retakes or flubs from the transcript), make a single `claude --bare -p --model sonnet --output-format json --json-schema ... --max-budget-usd X --permission-prompts none` call that receives only the transcript text and returns a cut list. ffmpeg then executes that list deterministically. The LLM never touches the video files.
  3. **Supervision phase:** an interactive or `/loop` session that reads the QC queue and failure logs and fixes the *pipeline* (not individual videos) when a failure class repeats.
- At 280/day (about 11.7/hour over 24h, or about 35/hour over an 8-hour day), per-video agent runs of tens of minutes are infeasible. Per-video LLM calls of seconds to about 1 minute on transcript text are feasible. Rate limits and costs need measuring with `total_cost_usd` on a pilot batch.
- Cloud sessions and cloud scheduled tasks are a poor fit for the render step, because they get a fresh clone with no local files and footage would need uploading. They could host the LLM-only cut-list step if footage or transcripts are synced to cloud storage.

### Gaps
- No official Anthropic guidance specific to media pipelines was found. I found no published per-call latency or throughput figures for `claude -p` at this volume, or the subscription-plan rate limits that apply to `-p` versus API-key billing. A pilot measurement is needed.
- The Agent SDK Python/TS pages (cost tracking, hooks) were not fetched in detail.

## Q2. Best practices for agentic coding on media pipelines (deterministic scripts, config, fixtures, logging)

### Takeaway
The official guidance generalizes directly: put rules that must always hold in code, hooks, or config rather than prose, give Claude pass/fail checks, and keep evidence. For media this means a golden-fixture test set, a declarative config, and per-video JSON logs.

### Cited Findings
- Deterministic enforcement belongs in hooks, deny rules, and scripts. Preferences belong in CLAUDE.md. "Keep the enforced set small... If you ever find yourself at forty of them, most are probably preferences." — [Best practices](https://code.claude.com/docs/en/best-practices)
- A `PostToolUse` hook can run a formatter after every Edit/Write. A `PreToolUse` hook exiting with code 2 can block edits to protected paths (for example, raw-footage folders). Real enforcement should use `command`/`http` hooks with `onFailure: "block"`; `prompt`/`agent` hooks are model-judged and not deterministic. — [Best practices](https://code.claude.com/docs/en/best-practices)
- A read-only reviewer subagent (`tools: Read, Grep, Glob`) is limited by the harness, not just the prompt. `/code-review` reviews the diff in a fresh subagent that "isn't swayed by the reasoning that produced the code". — [Best practices](https://code.claude.com/docs/en/best-practices)
- Two-pass loudnorm is the standard for linear (non-compressing) normalization: pass 1 measures with `print_format=json`, and pass 2 feeds `measured_I/TP/LRA/thresh` back with `linear=true`. Single-pass uses dynamic mode, which alters dynamics. — [DEV: two-pass loudnorm](https://dev.to/masonwritescode/two-pass-loudness-normalization-with-ffmpeg-loudnorm-the-right-way-1nm3); [ffmpeg loudnorm docs mirror](https://ayosec.github.io/ffmpeg-filters-docs/8.0/Filters/Audio/loudnorm.html)

### Inferences
- Suggested repo shape: `config/style.yaml` (thresholds, padding ms, caption style, LUFS target); `pipeline/` (probe → CFR normalize → transcribe → align → cut-list → render → QC); `fixtures/` (10–30 representative clips: low light, noisy, fast talker, long pauses, music bed, retakes) with expected cut lists and expected QC outcomes; `logs/<video_id>.json` (input probe, parameters, cut list, QC metrics, pass/fail, durations, cost). A Stop hook runs `pytest fixtures/` so Claude cannot declare a pipeline change done while fixture outputs regress.
- Make every stage idempotent and resumable (write to temp, then atomically rename to `done/`), so a crash mid-batch does not corrupt or duplicate output.

### Gaps
- I found no authoritative practitioner write-ups specifically on "Claude Code + ffmpeg batch pipelines". The above combines official generic guidance with standard engineering practice.

## Q3. Folder watching / queue patterns on macOS, job queues, parallelism

### Takeaway
On a Mac, use launchd as the supervisor: either a `WatchPaths` agent for a single flat inbox, or a KeepAlive agent running an fswatch/FSEvents-based worker. Treat file events only as wake-up signals, and keep the real queue state in SQLite. Wait for files to finish copying before processing.

### Cited Findings
- launchd `WatchPaths` watches only the listed paths and does not recurse; FSEvents is the API for whole-tree watching and is not integrated with launchd. — [launchd-dev thread](https://lists.macosforge.org/archives/list/launchd-dev@lists.macosforge.org/thread/ZJ7H3KCMQI6N7E44M2AQ7HJW6WJXACCL)
- Reliability anecdotes: a WatchPaths trigger that worked on one machine but never ran on others, and launchd failing to monitor watch paths on data disks (it rechecks on mount-table updates). — [Apple Dev Forums profile post](https://origin-devforums.apple.com/forums/profile/rantolo); [launchd-dev message](https://lists.macosforge.org/archives/list/launchd-dev@lists.macosforge.org/message/TCVJ4SBNSV4J5SKIDER4B7RA3SM2MTTT)
- fswatch's macOS default monitor is FSEvents, described as having "no known limitations" and scaling well with file count. — [fswatch README](https://raw.githubusercontent.com/emcrisostomo/fswatch/master/README.md); [fswatch man page](https://www.mankier.com/1/fswatch)
- FSEventStream limits (undocumented by Apple, community-reported): 512 per process, 1024 system-wide. FSEvents reports *that* something changed, not reliably copy versus move versus rename. — [watchexec macOS FSEvents notes](https://watchexec.github.io/docs/macos-fsevents.html); [Apple forum](https://developer.apple.com/forums/thread/838634)
- "Filesystem events are wake-up signals, not a session ledger" (a practitioner argument for reconciling against state on each wake). — [DEV Community](https://dev.to/agentis/filesystem-events-are-wake-up-signals-not-a-session-ledger-51f2)

### Inferences
- Pattern: inbox folder → watcher wakes the worker → worker scans the inbox, skips files whose size or mtime changed in the last N seconds (still copying from AirDrop or iCloud) → inserts a row into SQLite `jobs(id, path, sha, status, attempts, stage, error, started_at, finished_at)` → claims jobs with a transaction (`UPDATE ... WHERE status='queued' LIMIT 1`). A launchd periodic sweep (`StartInterval`) catches any missed events. Redis is unnecessary at about 300 jobs/day on one machine.
- Parallelism: the heavy stages are transcription (GPU/ANE-bound) and H.264/HEVC encoding (VideoToolbox hardware encoder or CPU). A reasonable starting point is 1 transcription worker plus 2–4 encode workers per Apple Silicon Mac, tuned by measurement. Throughput needed is about 12/hour (24h) to 35/hour (8h). Hazel is a GUI alternative to launchd/fswatch but adds no queue semantics.

### Gaps
- No head-to-head reliability benchmark of WatchPaths vs fswatch vs Hazel. No sourced per-model Apple Silicon throughput numbers for Whisper or VideoToolbox encoding were gathered here, so those need a pilot measurement.

## Q4. Realistic accuracy of automated silence/filler cuts and Whisper captions; common failure modes

### Takeaway
Treat automated silence cutting and stock Whisper captions as "mostly right with a predictable tail of errors". Word timestamps from raw Whisper are unreliable and biased early, and forced alignment (WhisperX-style) helps but degrades in noise. Whisper hallucinates text on silence and non-speech, and it does not transcribe fillers consistently, which matters if filler removal is driven by the transcript. Clipped word endings and breaths are the classic silence-cut failures. iPhone VFR footage causes A/V drift unless it is normalized to CFR first.

### Cited Findings
**Timestamps**
- The WhisperX authors state that Whisper's buffered long-form transcription is "prone to drifting, hallucination" and its timestamps are too unreliable for word-level use. WhisperX uses VAD pre-segmentation plus phoneme forced alignment and reports state-of-the-art word segmentation (the authors' own benchmarks). — [WhisperX paper (Interspeech 2023)](https://www.isca-archive.org/interspeech_2023/bain23_interspeech.pdf); [HF paper page](https://huggingface.co/papers/2303.00747)
- CrisperWhisper (an independent comparison) found WhisperX's word-segmentation F1 drops more sharply on noisy audio than a DTW-based Whisper variant, attributed to wav2vec2 alignment being less noise-robust. CrisperWhisper targets verbatim transcripts (including fillers) with accurate timestamps. — [CrisperWhisper arXiv 2408.16589](https://arxiv.org/pdf/2408.16589) (via search snippet; arXiv not directly fetchable here)
- FA-Bench (arXiv 2609.32396, CMU) reportedly finds Whisper word timestamps run about 150 ms early, and several commercial APIs more than 50 ms late. — [FA-Bench](https://arxiv.org/pdf/2609.32396) (abstract snippet only, unverified)

**WER / hallucination**
- Open ASR Leaderboard: the best open English average WER is about 5.6% (Canary-Qwen-2.5B 5.63%, Granite-Speech-3.3-8B 5.74%). Conformer+LLM decoders are most accurate but slower, and CTC/TDT decoders (the Parakeet family) are much faster. — [Open ASR Leaderboard paper](https://arxiv.org/html/2510.06961v3); [The Decoder summary](https://the-decoder.com/open-asr-leaderboard-tests-more-than-60-speech-recognition-models-for-accuracy-and-speed/). Note: the search snippet's model and dataset counts were garbled, so I did not report them.
- Deepgram (a competitor, Nov 2023) reported large-v3 median WER of 53.4 vs 12.7 for large-v2 on its real-world set, and about 4x more hallucination. This is a vendor-run test and should be treated with caution. — [Deepgram](https://deepgram.com/learn/whisper-v3-results)
- Calm-Whisper: large-v3 produced text on 99.97% of UrbanSound8K non-speech clips (vs 13.52% for Conformer-CTC), often "so" (55.2%) or filler-like tokens. — [Calm-Whisper arXiv 2505.12969](https://arxiv.org/pdf/2505.12969)
- Barański et al. built a "bag of hallucinations" for post-filtering large-v3 output on non-speech. — [arXiv 2501.11378](https://arxiv.org/html/2501.11378v1)
- Hallucinations (repeats or invented passages) are most common in long-form audio with long silences between utterances. — [Distil-Whisper paper](https://arxiv.org/pdf/2311.00430)
- A small study (42 silence clips) found large-v3 produced non-empty output on 61.9%, and turbo over-repeated on repetition tests. — [arXiv 2609.32560](https://arxiv.org/pdf/2609.32560) (small sample, preliminary)

**Fillers**
- Whisper has no option to include or exclude fillers. Prompting for disfluencies makes inclusion more likely "however, it often causes Whisper to hallucinate." — [ASR for non-native English, arXiv 2503.06924](https://arxiv.org/pdf/2503.06924)
- Standard WER scoring removes "um/uh" before scoring, so headline WERs say nothing about filler capture. — [SLaTE 2025 paper](https://www.isca-archive.org/slate_2025/lin25b_slate.pdf)

**Silence cuts**
- auto-editor's `--margin` adds padding before and after speech (it can be asymmetric, for example `0.3s,1.5sec`). The maintainer suggests margin 0 plus mincut about 0.5s for tight cuts. A user reported Premiere exports with "sentences/words cut off" and long silent clips. — [auto-editor README](https://raw.githubusercontent.com/WyattBlue/auto-editor/31.9.0/README.md); [discussion #438](https://www.github.com/WyattBlue/auto-editor/discussions/438); [discussion #404](https://www.github.com/WyattBlue/auto-editor/discussions/404)
- Cuts near the room noise floor clip word endings; quiet breaths before sentences are natural, and removing them sounds abrupt. Guides advise treating automatic silence detection as a starting point. — [Nerdbot](https://nerdbot.com/2026/09/16/why-automatic-silence-removal-cuts-off-words-and-how-to-fix-it/); [Root Nation](https://root-nation.com/en/soft-en/lifehacks/en-silence-detection-settings-explained-volume-threshold-minimum-duration-and-buffer/)

**iPhone VFR**
- The iPhone creates VFR video, especially in low light. Premiere does not support VFR editing, and the advice is to transcode to CFR first (HandBrake, Shutter Encoder, or ffmpeg's `fps` filter to the dominant rate) and verify with MediaInfo ("Constant"). — [Adobe community](https://community.adobe.com/t5/premiere-pro/audio-getting-out-of-sync-w-iphone-video/m-p/9142618); [VideoHelp](https://forum.videohelp.com/showthread.php?p=2686830)
- Caveats: re-encoding while copying audio can keep VFR flags and still drift (an ffmpeg-user thread). An ffmpeg trac ticket (#10529) reports VFR→CFR conversion producing de-synced video. An Apple discussion reports A/V sync issues with third-party apps on iPhone 15 Pro Max VFR. — [ffmpeg-user thread](https://lists.ffmpeg.org/archives/list/ffmpeg-user@ffmpeg.org/thread/C6736R6GLSNHCKXJSJ2L5UFOEKBOIFBS/); [ffmpeg trac #10529](https://ffmpeg.org/pipermail/ffmpeg-trac/2023-August/066867.html); [Apple discussions](https://discussions.apple.com/thread/256095059)

### Inferences
- Common failure modes to design around: (1) clipped word onsets and endings from tight thresholds or a negative timestamp bias, so pad about 50–150 ms (tunable) and snap cuts to aligned word boundaries plus low-energy points; (2) breath and dramatic-pause removal that makes speech sound rushed; (3) hallucinated captions over music, silence, or b-roll; (4) missing or inconsistent filler tokens, so transcript-only filler removal misses some "um"s (consider a verbatim model such as CrisperWhisper, or an acoustic filler detector); (5) A/V drift on VFR sources, which normalize to CFR at ingest; (6) jump-cut visual jarring on dense cuts; (7) brand and proper-noun misspellings in captions, which a custom vocabulary/prompt list plus a post-correction dictionary can address.
- Raw Whisper should not be the source of cut timestamps. Use forced alignment (WhisperX or similar) or a model with better native timestamps, and benchmark on the user's own fixtures.

### Gaps
- No rigorous published benchmark of false-cut rates for automated silence removal on talking-head shorts. The numbers above are anecdotal or vendor-sourced.
- No independent current WER for large-v3-turbo or Parakeet on short-form social audio was retrievable (arXiv blocked; leaderboard snippets incomplete). Check the live HF Open ASR Leaderboard.

## Q5. Automated checks, confidence scoring, human review design, and what "100% done" means at 280/day

### Takeaway
At 280/day, "100% done" realistically means 100% of videos *processed and passed through automated QC gates*. Within that, an auto-pass tier ships without human viewing, a flagged tier gets a short human review, and a random sample of auto-passed videos is spot-checked to measure the true escape rate. It does not mean 100% error-free. With no published silence-cut error rates, the escape rate must be measured on the user's own footage.

### Cited Findings
- ffmpeg `loudnorm` defaults: I = -24.0 LUFS (range -70 to -5), LRA = 7.0, TP = -2.0 dBTP. — [ffmpeg 8.0 loudnorm docs mirror](https://ayosec.github.io/ffmpeg-filters-docs/8.0/Filters/Audio/loudnorm.html)
- -24 LUFS is aimed at broadcast; streaming platforms typically use -14 to -16 LUFS. — [DEV loudnorm guide](https://dev.to/javidjamae/ffmpeg-loudnorm-filter-ebu-r128-loudness-normalization-guide-15d4)
- Hallucination post-filtering with a known-phrase list ("bag of hallucinations") is a documented mitigation. — [arXiv 2501.11378](https://arxiv.org/html/2501.11378v1)
- Verify CFR with MediaInfo frame-rate mode "Constant". — [VideoHelp](https://forum.videohelp.com/showthread.php?p=2686830)
- Asking for evidence and using a separate reviewer that "never saw your conversation" are recommended for unattended runs. — [Best practices](https://code.claude.com/docs/en/best-practices)

### Inferences
**Automated gate checks (ffmpeg/ffprobe; filter names are standard ffmpeg, but defaults could not be verified because ffmpeg.org was blocked):**
- Probe: the output has video and audio streams, the expected resolution (1080x1920), CFR, and the target codec.
- Duration: |video duration − audio duration| < about 1 frame; output duration within the expected range (for example, 15–90s); the cut ratio (output/input) within the normal band, where an outlier suggests over- or under-cutting.
- Loudness: an `ebur128` measurement on the output within ±1 LU of target (for example, -14 LUFS) and true peak ≤ -1 dBTP.
- `blackdetect` / `freezedetect`: no black or frozen segments beyond a threshold (catches failed renders and frozen VFR frames). `silencedetect` on the output: no residual silences above X ms, and no audio dropouts.
- Caption–transcript alignment: re-transcribe the *rendered* output and compare against the burned caption text (WER between them under a threshold), and check that caption timings fall within speech regions. This catches cut-induced desync and missing words.
- Cut-boundary audit: for every cut point, check that no aligned word straddles the cut (a mid-word cut), and that the energy at the cut is below the threshold.
- Hallucination filter: flag caption segments over non-speech (VAD = 0), repeated n-grams, and phrases from the hallucination list.
- Brand dictionary: flag any proper nouns or product names not in the approved spelling list.

**Confidence scoring:** combine ASR average log-prob and no-speech probability per segment, alignment scores, the number of near-threshold cuts, cut density, loudness deviation, and the caption-vs-re-transcription WER into a single score. Thresholds should be calibrated on the first 200–500 human-reviewed videos so the auto-pass bucket meets a target escape rate.

**Human review queue:** a web page per video with a contact sheet (thumbnails at every cut point), a waveform with cut markers, the flagged reasons, and a 2x-speed player (with captions). One-click approve, reject with a reason code, or "fix" with a trim nudge. Reason codes feed back into config and threshold tuning via the Claude Code supervision session.

**Sampling:** start at 100% review during calibration. Then review all flagged videos plus a random 5–10% of auto-passed ones, adjusting the rate based on the measured escape rate. At 280/day, a 2x-speed review of 30–60s shorts is about 15–30s of watch time plus decision time, so a 100% human review of about 280 videos is roughly 2–3 reviewer-hours/day (an estimate, not sourced). Reviewing only flagged videos plus a 10% sample cuts that substantially.
- "100% done" should be defined operationally: every input reaches a terminal state (published-ready, or rejected with a reason), with no silent failures, and a tracked weekly escape rate (defects found post-publish or in the spot-check sample).

### Gaps
- blackdetect/freezedetect/silencedetect default thresholds were not verified (ffmpeg.org blocked, and search returned nothing). Confirm them against local `ffmpeg -h filter=blackdetect`.
- No sourced industry benchmarks for acceptable escape rates or sampling percentages in automated short-form editing. The 5–10% spot-check figure is a standard QA heuristic, not a sourced number.
- Platform-specific loudness targets for TikTok, Reels, and Shorts are not officially published in sources found here. The -14 to -16 LUFS range is a general streaming guideline.
