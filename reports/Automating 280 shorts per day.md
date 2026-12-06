# Stop editing videos, build the factory

**Bottom line:** Karl can get to 280 finished videos a day, but only by changing what Claude Code does. Today it edits each video by hand in a chat, at 60+ minutes a video, which works out to **280 hours of editing a day**. That cannot scale. Instead, Claude Code should spend a few sessions **building one editing script**. After that, the script runs unattended on the Mac and edits every video the same way. Claude only does the judgment step: it reads each transcript and decides what to keep, which costs about **$0.001–$0.07 per video** depending on the model and whether prompt caching is used. Based on published component benchmarks, a high-end Apple Silicon Mac (Max-class chip) should finish a full day's Shorts in roughly **1–3 hours of machine time**, plus an estimated 2–5 hours more if every video also gets a cleaned long-form version. These are my estimates, not measured results. Running the whole thing at home costs about **$15–$450 a month** in Claude fees. A comparable cloud setup runs about **$300–$1,000 a month**, and commercial tools with APIs run about **$4,000–$10,000+ a month** at this volume. The hard limit is quality, not speed. "100% done" can realistically mean every video is processed and passes automatic checks, with a person reviewing the flagged ones plus a small random sample. It cannot mean zero mistakes. Several vendor prices below came from search snippets because the vendor sites were blocked during research, so re-check them before buying anything (see the re-check table at the end).

## Interactive editing needs 280 hours a day; a build-once script needs a few

The core problem is how the work is set up, not the computer. One interactive session at 60+ minutes per video would need about a dozen sessions running around the clock just to keep up. The context-filling slowdown Karl sees is also expected. Anthropic's own guidance says to keep project memory short, start fresh sessions from a written spec, and put any rule that must happen every time into code or a "hook" rather than into instructions ([Claude Code best practices](https://code.claude.com/docs/en/best-practices)). In practice that means Claude Code should **write** a pipeline (a program plus a settings file and a test set) and then step out of the per-video loop.

Claude still has a role for each video, but a narrow one. Claude Code has a headless mode (`claude -p`) that runs without a chat and returns structured JSON that matches a fixed format. It also has a `--bare` flag for scripted calls that skips loading project files so it starts faster, plus a per-run spending cap ([Run Claude Code programmatically](https://code.claude.com/docs/en/headless)). One catch: bare mode **requires an Anthropic API key and does not use the Claude subscription login** (same source). Because per-video calls are billed through the API either way, the simplest option is to call the Claude API directly from the script. That unlocks the 50% Batch discount and prompt caching, covered below. Claude Code's scheduled tasks are the wrong tool for running the queue. Desktop tasks skip runs when the Mac sleeps, and cloud tasks get a fresh copy of the project with no access to local files ([Scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks); [Desktop scheduled tasks](https://code.claude.com/docs/en/desktop-scheduled-tasks)). Use a standard macOS background service plus a file watcher instead. The fswatch tool's default macOS monitor is described as having "no known limitations" ([fswatch README](https://raw.githubusercontent.com/emcrisostomo/fswatch/master/README.md)).

Here is the working split. In the **build phase**, an interactive Opus session writes the pipeline from a spec. A "Stop hook" re-runs a test set of 10–30 sample clips, so Claude cannot call a change finished while the outputs get worse. In the **run phase**, a plain background worker processes videos with no chat at all. In the **supervision phase**, Karl opens a Claude Code session only when the same kind of failure keeps showing up, and fixes the *pipeline*, not individual videos.

## One Mac can edit the whole day's footage in a few hours

Each step of the job runs well on Apple Silicon. Transcription is the step people expect to be slow, and it isn't. The Parakeet speech model ran at **73x realtime on an M3 Max** (95x in a compressed version) in a third-party vendor benchmark, seen only as a search snippet ([sonic-speech](https://huggingface.co/spaces/sonic-speech/README/blob/main/README.md)). At that speed, the day's roughly 23 hours of raw audio transcribes in about **15–20 minutes**. Whisper-based models are slower: about 2–5x behind Parakeet on an M4 in a community speed test ([mac-whisper-speedtest](https://github.com/anvanvan/mac-whisper-speedtest)). Even so, they would finish in about an hour. No published figures exist for how accurate Parakeet's word timings are, so the pilot must check them on Karl's footage. If they are off, the fallback is a forced-alignment pass (WhisperX-style) after transcription.

Rendering is the bigger job. Apple's hardware video encoder handles 1080p at **hundreds of frames per second** in user reports ([Tao of Mac](https://taoofmac.com/space/notes/2023/12/03/1900); [FFmpeg-user list](https://ffmpeg.org/pipermail/ffmpeg-user/2021-October/053727.html)). An **M4 Max has two video encoders versus one on the M4 Pro** ([Apple newsroom](https://www.apple.com/newsroom/2024/10/apple-introduces-m4-pro-and-m4-max/)). The fastest caption method is to burn styled subtitle files into the video with ffmpeg, in the same pass as the cuts. The Remotion animation framework draws every frame in a headless browser, which is much slower on one machine ([Remotion concurrency docs](https://remotion.dev/docs/terminology/concurrency)).

| Daily stage (280 videos, ~75 s Shorts) | My estimate on an M-series Max |
|---|---|
| Transcription with word timings (Parakeet) | ~15–20 min |
| Silence/gap analysis | ~5–15 min |
| Claude decides keeps, hook, title (API, in parallel) | ~10–30 min |
| Render Shorts: cut, 9:16 crop, captions, overlays | ~30–90 min |
| **Total for Shorts only** | **~1–3 h** |
| Add a cleaned long-form version of every video | likely +2–5 h (my extrapolation; long-form output is ~3x the Shorts footage) |

Three cautions go with this table. First, it is built from separate component benchmarks; nobody has published an end-to-end test of this exact job. Second, Karl's Mac chip is unknown, and a **Pro or base chip roughly doubles render time**. Third, "long-form" still needs defining. It could be a cleaned 16:9 version of each take or a weekly compilation, and the choice changes both render time and how Karl should film. Even if every number is 2–3x too optimistic, a Max-class Mac still finishes overnight. The right next step is to time 10 real videos.

### The rules Karl cares about, translated into settings

**Silence removal.** Cut using the transcript's word timings, not loudness alone. Loudness cutting is how tools like auto-editor clip off the ends of words; users have reported "sentences/words cut off" ([auto-editor discussion #404](https://www.github.com/WyattBlue/auto-editor/discussions/404)). Use a model that gives accurate word timings, because raw Whisper timestamps "can be inaccurate by several seconds" ([WhisperX](https://github.com/m-bain/whisperX)).

**The ≤0.01s gap rule needs an honest caveat.** At 30 fps a single video frame lasts 33 ms, so 0.01 s is smaller than the smallest cut a video can make. The pieces will butt together with no dead frames between them. But setting the padding around each word to zero clips breaths, plosives ("p", "b") and word endings, and that sounds choppy. Guides on silence removal warn about exactly this ([Nerdbot](https://nerdbot.com/2026/09/16/why-automatic-silence-removal-cuts-off-words-and-how-to-fix-it/)). My recommendation is to make the padding a named setting, start around 30–80 ms, and let Karl tune it by ear on the test clips. Do not assume the strict number sounds best.

**Lip sync.** Cut audio and video with the same timestamps in one re-encode. Never use a "fast copy" cut, because it can only cut at keyframes and lets audio drift. Also convert iPhone variable-frame-rate footage to a constant frame rate at intake. iPhones record variable frame rate, especially in low light, and that is a known cause of audio drift ([Adobe community](https://community.adobe.com/t5/premiere-pro/audio-getting-out-of-sync-w-iphone-video/m-p/9142618)).

**Filler words ("um", "uh").** Whisper has no setting to keep fillers, and prompting it to do so "often causes Whisper to hallucinate" ([arXiv 2503.06924](https://arxiv.org/pdf/2503.06924)). As a result, transcript-only filler removal will miss some. CrisperWhisper is built to catch fillers, but its model weights are **non-commercial only**, so a monetized affiliate channel would need a separate licence ([CrisperWhisper](https://github.com/nyrahealth/CrisperWhisper)). The practical fix is to also cut any sound that doesn't line up with a transcribed word.

## Claude's editing judgment costs pennies if it never touches timestamps

The safe design is for **Claude to pick numbered transcript lines, never timestamps**. Practitioners report that pasting a transcript and asking for timestamps "produces great titles and fabricated times" ([DEV Community](https://dev.to/masonwritescode/auto-generate-video-chapters-with-whisper-an-llm-without-hallucinated-timestamps-1oej)). Working agent designs give each speech chunk an ID, check Claude's picks in code, and let ffmpeg do the cutting ([DEV Community](https://dev.to/catalinavidal/build-a-video-editing-agent-that-ships-35f)). Retakes are the main editorial problem in talking-head footage. To help Claude, the code can flag near-duplicate sentences next to each other, and Claude then picks the best take. That is my design suggestion; no published accuracy benchmark exists for LLM retake detection.

Anthropic list prices (fetched directly) per million tokens are **Haiku 5.5 $0.10 in / $0.50 out**, **Sonnet 5.5 $2 / $10**, and **Opus 5.5 $4 / $20**. The Batch API gives **50% off**, and the discount stacks with prompt caching ([Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing)). Most batches finish within an hour, with a 24-hour maximum ([Batch processing docs](https://platform.claude.com/docs/en/build-with-claude/batch-processing)). My estimates below assume a numbered-line transcript of about 3,000 tokens, a cached rules prompt of about 4,000 tokens, and about 2,000 tokens of output per video:

| Model | Per video (cached) | Per month, 280/day | With Batch |
|---|---|---|---|
| Haiku 5.5 | ~$0.001 | ~$11–15 | ~$6–8 |
| Sonnet 5.5 | ~$0.026 | ~$220 | ~$110 |
| Opus 5.5 | ~$0.053 | ~$445 | ~$225 |

Sending raw per-word timing data instead of numbered lines adds about $200 a month on Sonnet and invites made-up timestamps. Adding a few sampled frames per finished clip as a vision check costs about $0.15 a day on Haiku ([Anthropic vision docs](https://platform.claude.com/docs/en/build-with-claude/vision) for the token math). A sensible mix is Sonnet for the main editing pass and Opus only for takes the script flags as unclear. Token counts here are estimates; confirm them on a real transcript before budgeting.

## The cloud is cheap, but home upload speed is the real limit

Renting cloud computers is affordable. Modal lists an L4 GPU at about **$0.80/hour** and CPU at $0.0000131 per core-second ([Modal pricing](https://modal.com/pricing), snippet only). Google Cloud Run lists an L4 at about **$0.67/hour**, starting in about 5 seconds and shutting down to zero when idle ([Cloud Run pricing](https://cloud.google.com/run/pricing)). Managed transcription runs from **$0.04 per audio-hour on Groq** (about $28 a month at this volume) up to about $100–250 a month for AssemblyAI, Deepgram, AssemblyAI or OpenAI ([Groq docs](https://console.groq.com/docs/model/whisper-large-v3-turbo); [Deepgram pricing](https://deepgram.com/pricing)). RunPod bills serverless GPUs per second and claims cold starts under 200 ms ([RunPod serverless](https://www.runpod.io/serverless-api)). AWS MediaConvert is cheap per minute ([AWS MediaConvert pricing](https://aws.amazon.com/mediaconvert/pricing)), but it is a format converter, not an editor: it can't add animated captions, reframing or overlays, so it adds little here. Storage on Cloudflare R2 costs **$0.015 per GB-month with free downloads**, while Backblaze B2 costs about $0.006 per GB-month and AWS S3 about $0.023 per GB-month plus about $0.09 per GB to download ([Infratally](https://infratally.com/articles/cloudflare-r2-vs-aws-s3-vs-backblaze-b2-2026/)). My estimates for keeping 30 days of raw footage on R2: about **$38 a month at 1080p** or **$107 at 4K** ($25 at 4K if kept only 7 days). B2 is about 60% cheaper for archives. S3 would add about $70 a month just to download the finished clips. Adding it all up, a full cloud pipeline comes to roughly **$300–$1,000 a month**, about $0.04–$0.12 per finished Short. That is my roll-up of the unit prices above, and it covers Shorts rendering only.

The real problem is upload bandwidth. Using about 60 MB per minute for 1080p iPhone HEVC and 170 MB per minute for 4K ([VideoProc](https://videoproc.com/iphone-video-processing/iphone-video-size-per-minute.htm)), a day of raw footage is about **84 GB at 1080p or 238 GB at 4K**. On a 50 Mbps home upload that takes about 4 hours at 1080p, or about 11 hours at 4K, every day (my arithmetic). Since the Mac already holds the files and can do the work in hours, sending everything to the cloud adds cost and delay. The cloud makes sense for overflow capacity or for heavy animated captions (Remotion's cloud mode spreads one render across up to 200 parallel workers, per [Remotion Lambda docs](https://www.remotion.dev/docs/lambda/concurrency)), not as the default. Either way, **film vertical 1080p** unless Karl needs to reframe from a landscape shot.

## Commercial editing tools cost $4,000–$10,000+ a month and still break at this volume

Every self-serve plan falls far short of about 42,000 raw minutes a month. Most tools in this category are built to find clips inside long podcasts, not to tighten one short take.

| Tool | Est. monthly cost at 280/day | Deal-breaker at this volume |
|---|---|---|
| Submagic API | ~$4,200–6,300 (at $0.10–0.15/min) ([Submagic pricing](https://submagic.co/pricing)) | Unclear whether silence and bad-take removal can be controlled through the API; can't enforce Karl's exact gap rules |
| Klap API | ~$10,400 ($0.44 per input + $0.32 per short + $0.48 per export) ([Klap API](https://klap.app/api)) | Billed per video, so short takes are expensive |
| OpusClip | Business plan only, price on request | Pro/Max API capped at 15 h/month; 10-credit minimum per project roughly doubles usage on 3–7 min clips ([OpusClip API](https://help.opus.pro/api-reference/overview)) |
| Vizard | Custom contract over 10,000 min/month | API limit of 10–20 jobs/hour; 10/hour allows only 240 a day ([Vizard docs](https://docs.vizard.ai/docs/pricing)) |
| Descript API (beta) | ~$900–1,170 in seats (estimate) | No local file export yet, only share links ([Kompozy](https://kompozy.io/news/descript-2026-api-mcp-ai-editing-updates)) |
| Shotstack (render only) | ~$470–1,900 | Doesn't make edit decisions; you still need transcription and Claude ([Plainly](https://www.plainlyvideos.com/blog/best-video-editing-api)) |
| Gling, FireCut, AutoCut, TimeBolt, CapCut | Cheap per seat | No API; CapCut's terms reportedly prohibit automation ([Wireflow](https://www.wireflow.ai/blog/capcut-api)) |

Splitting the volume across many cheap accounts to avoid enterprise pricing breaks some vendors' terms. OpusClip, for example, explicitly forbids sharing accounts ([OpusClip ToS](https://www.opus.pro/terms-of-service)). Quality is also capped: testers measured about **95% caption accuracy for OpusClip and 89–91% for Vizard** ([NextClip](https://www.nextclip.pro/blog/submagic-vs-vizard-vs-opusclip)). A 95% rate still means several wrong words in a 60-second Short.

### Ranked options

| Rank | Option | Monthly cost | Fit |
|---|---|---|---|
| 1 | **Mac pipeline built once by Claude Code + Claude API per video** | ~$15–450 (Claude only) | Best control over Karl's exact rules; no upload bottleneck |
| 2 | Same pipeline, with cloud overflow or Groq transcription | ~$300–1,000 | Use if the Mac is a Pro/base chip or long-form doubles the load |
| 3 | Submagic API for captions/polish on clips the pipeline has already cut | ~$1,050–1,600 (my estimate: ~10,500 finished min at $0.10–0.15/min) | Worth it only if its caption style beats self-built captions |
| 3b | Submagic API end to end on all raw footage | ~$4,200–6,300 | Less control over Karl's gap and padding rules |
| 4 | OpusClip Business / Vizard enterprise / Klap | Quote to ~$10,000+ | Designed for clipping long videos, not tightening short takes |
| 5 | Keep editing interactively per video | 280 h/day of agent time | Not feasible |

## "100% done" means every video reaches a final state, not zero mistakes

Automation has a predictable tail of errors: clipped word endings, rushed-sounding speech where breaths were removed, Whisper inventing text over silence (one study found large-v3 produced text on 99.97% of non-speech clips; [Calm-Whisper](https://arxiv.org/pdf/2505.12969)), misspelled brand names, and audio drift on variable-frame-rate footage. The workable definition of done is that **every input ends up either ready to publish or rejected with a reason, with no silent failures**, and the share of bad videos that slip through is measured weekly.

Free automatic checks catch most problems before a human looks:

| Check | What it catches |
|---|---|
| Format and length | Video and audio lengths match within a frame; output is 1080x1920; cut ratio is in the normal range |
| Black/frozen frames | Failed renders and frozen frames from variable-frame-rate footage |
| Loudness | Close to the -14 to -16 LUFS typical of streaming platforms ([DEV loudnorm guide](https://dev.to/javidjamae/ffmpeg-loudnorm-filter-ebu-r128-loudness-normalization-guide-15d4)) |
| Cut boundaries | No word is cut in the middle |
| Captions vs. re-transcription | Missing words and caption drift (re-transcribe the finished clip and compare it with the burned-in captions) |
| Brand spell-list | Misspelled affiliate product names |

These checks add up to a confidence score. High-scoring videos ship automatically, and low-scoring ones go to a simple review page showing thumbnails at every cut and a 2x-speed player. Review **100% of videos for the first 200–500**, use what you learn to set the score thresholds, then review only flagged videos plus a random 5–10% sample. Reviewing all 280 a day is about 2–3 hours of human time (my estimate), so sampling is what makes "near-100%" sustainable. The 5–10% figure is a standard QA rule of thumb, not an industry benchmark.

### Step-by-step plan

| Step | What happens | Move on when |
|---|---|---|
| 1. Write the spec | In Claude Code, write a SPEC.md defining a "done" Short and long-form: gap and padding settings, caption style, loudness target, and what long-form means | Karl signs off on the spec |
| 2. Build the test set | Collect 10–30 real clips covering low light, fast talking, retakes and long pauses, each with the edit Karl expects | Clips and expected results saved |
| 3. Build the pipeline | In a fresh session, Claude Code writes: intake → constant frame rate → Parakeet transcription → numbered lines → Claude API picks → cut list → one ffmpeg render (Short + long-form) → checks → logs. A Stop hook runs the test set | All test clips pass |
| 4. Timed pilot | Run 10 representative videos and time each stage on Karl's actual Mac | Real hours per day known; decide Mac vs cloud overflow |
| 5. Automate intake | Background service + file watcher on an inbox folder, a small database tracking each job, 1 transcription + 2–4 render workers | Runs unattended overnight |
| 6. Calibrate | Human-review 100% of the first 200–500 outputs and record reason codes for rejects | Score thresholds set; escape rate known |
| 7. Steady state | Auto-ship high scorers; review flagged + 5–10% sample; fix the pipeline when the same failure repeats | Weekly escape rate is stable |

B-roll and assets need a tagged library of Karl's own clips and images that Claude can choose from. Open-source projects such as vidpipe (word-timed silence removal with karaoke captions) are useful code references ([vidpipe](https://github.com/htekdev/vidpipe)), but none does this exact batch job off the shelf.

### Prices to re-check before buying

| Item | Why it's uncertain |
|---|---|
| Every price and limit in the commercial-tools table (Submagic, Klap, OpusClip, Vizard, Descript, Shotstack) | All vendor sites were blocked; figures come from search snippets and third-party, often affiliate, reviews |
| Parakeet 73x speed on M3 Max | Vendor benchmark seen only as a search snippet; the whole Mac time estimate depends on it |
| Modal GPU/CPU rates | Site blocked; figures from search snippets |
| Deepgram, AssemblyAI transcription rates | Official pages blocked; third-party sources disagree ($0.0043 vs $0.0048/min; AssemblyAI $0.15–0.30/h) |
| Submagic volume packs above 1,000 min | $0.10/min figure comes only from a third-party guide |
| OpusClip API tier and Business price | Guides disagree on which plans include API access; no public Business price |
| Vizard top-tier price and rate limits | Live page showed discount labels without readable prices |
| Klap volume discounts, Captions API rate | Not visible in snippets |
| Descript API metering and seat terms | Whether API usage draws down media hours is undocumented |
| Groq word-level timestamps | Not verified; required for this pipeline |

## Conclusion

Karl doesn't need a faster editor. He needs to stop using Claude Code as the editor and use it to build and maintain an editing system. Once that change is made, cost and speed largely stop being the problem: a day's judgment calls cost dollars, and a capable Mac finishes the footage overnight. What actually decides success is the quality loop: a spec Karl agrees with, a test set that blocks regressions, and a confidence score tuned on a few hundred human-reviewed videos. Commercial tools are mainly worth keeping as a benchmark for caption styling, not as the engine.

The biggest unknowns are specific and cheap to settle. Which chip is in Karl's Mac? What does "long-form" mean? Does a 30–80 ms word padding sound right to him, given his ≤0.01s rule? A 10-video timed pilot answers all three, plus how far the estimates here are from reality, before any money goes to vendors or hardware.
