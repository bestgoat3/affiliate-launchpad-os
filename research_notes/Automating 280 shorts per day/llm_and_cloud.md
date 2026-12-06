# LLM API and Cloud Infrastructure for an Automated Shorts Pipeline (~280 videos/day)

Research date: 2026-12-06. All prices are list prices on that date or from the sources' dates, and they can change. Workload assumed throughout: 280 raw talking-head videos/day, 3–7 min each (5 min average), so about 1,400 raw minutes ≈ 23.3 audio-hours/day ≈ 700 hours/month (30 days). Output is 280 vertical clips of 45–90 s (about 75 s average), so about 350 output minutes/day.

Network note: modal.com and deepgram.com could not be fetched from this research session because they were outside its allowed network. Figures for those vendors come from search-result snippets and third-party summaries. platform.claude.com (Anthropic docs) was fetched directly.

---

## 1. Claude API: models, pricing, Batch, caching, structured outputs, tokens and cost per video

### Takeaway
At this volume, Claude costs very little. With compact segment-ID transcripts, the editorial pass costs about **$0.002/video on Haiku 5.5 (~$15/month)**, **~$0.03/video on Sonnet 5.5 (~$220–290/month)** or **~$0.05–0.07/video on Opus 5.5 (~$450–570/month)**, at standard rates for one call per video. The Batch API halves each of these, and caching the fixed system prompt cuts input cost further. LLM cost will be a small share of the total compared with transcription, compute and the human time saved.

### Cited Findings
**Current model lineup and per-token list prices (first-party Claude API, USD per million tokens, input / output)** — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- Claude Haiku 5.5 (current Haiku): **$0.10 / $0.50** for prompts ≤100K tokens, and $0.50 / $2.50 for prompts >100K. 5-minute cache write $0.125, 1-hour cache write $0.20, cache hit $0.01.
- Claude Sonnet 5.5 (current Sonnet): **$2 / $10**. Cache write $2.50 (5m) / $4 (1h), cache hit **$0.10** (0.05x).
- Claude Opus 5.5 (current Opus): **$4 / $20**. Cache write $5 (5m) / $8 (1h), cache hit **$0.20** (0.05x).
- Claude Fable 5.2 (top tier): $8 / $40. Older but still listed: Opus 5 / 4.8 / 4.7 / 4.6 at $5 / $25, Sonnet 5 at $2 / $10, Sonnet 4.6 at $3 / $15, Haiku 4.5 at $1 / $5.
- All Claude 4.6+ models except Haiku 5.5 have a 1M-token context at standard pricing. Haiku 5.5 is priced by prompt length, with the 100K-token threshold above — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- Claude 4.7 and later models (including Haiku/Sonnet/Opus 5.5) use a newer tokenizer that produces **about 30% more tokens** for the same text — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- `inference_geo: "us"` (US-only inference) adds a 1.1x multiplier. The default global routing uses standard prices — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- Bedrock and Vertex (Google-managed) set their own prices. Regional endpoints there carry a 10% premium over global — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)

**Message Batches API**
- **50% discount on both input and output tokens.** Batch prices: Haiku 5.5 $0.05 / $0.25, Sonnet 5.5 $1 / $5, Opus 5.5 $2 / $10 — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- Latency: "Most batches complete within 1 hour; maximum 24 hours." Results come back in any order and must be matched by `custom_id` — [Anthropic batch processing docs](https://platform.claude.com/docs/en/build-with-claude/batch-processing) (via Anthropic's bundled claude-api skill docs, cached 2026-11)
- Batch and caching discounts stack — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- Fast mode (2.5x faster output, premium price) cannot be combined with Batch — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)

**Prompt caching**
- 5-minute cache write costs 1.25x base input and 1-hour write costs 2x. A cache read costs 0.1x on most models, **0.05x on Opus 5.5 and Sonnet 5.5**, and 0.025x on Fable 5.1/5.2. A 5-minute cache pays off after one read; a 1-hour cache after two — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- A cache read refreshes the TTL. Requests sharing a prefix that start less than 5 minutes apart keep the 5-minute cache warm indefinitely. There are at most 4 breakpoints per request. The minimum cacheable prefix depends on the model (512–4,096 tokens), and shorter prefixes silently don't cache — [Anthropic prompt caching docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (via bundled skill docs)

**Structured outputs / tool use for JSON cut lists**
- Structured outputs constrain the response to a JSON schema via `output_config: {format: {...}}`; the older `output_format` parameter is deprecated. Strict tool use (`strict: true` on a tool) guarantees that tool inputs validate against the schema — [Anthropic structured outputs docs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) (via bundled skill docs)
- On Opus 5.5 and Sonnet 5.5, forced `tool_choice` (`any` / `tool`) returns a 400 error. The workaround is `auto` + `strict: true`, or structured outputs. Haiku 5.5 still lists token overhead for `any`/`tool`, meaning forced tool choice is supported there — [Anthropic pricing docs, tool-use token table](https://platform.claude.com/docs/en/about-claude/pricing)
- Tool use adds about 286 system-prompt tokens per request on Opus 5.5, Sonnet 5.5 and Haiku 5.5 — [Anthropic pricing docs](https://platform.claude.com/docs/en/about-claude/pricing)
- Thinking: Opus 5.5 cannot disable thinking (effort defaults to `medium`). Haiku 5.5 defaults to adaptive thinking at `medium` effort. Thinking tokens are billed as output tokens, so set effort `low` for simple cut-list jobs — [Anthropic models docs](https://platform.claude.com/docs/en/about-claude/models/overview) (via bundled skill docs)

### Inferences
**Token estimate per video (my estimate, not from a source):**
- Speech rate is about 150 wpm, so a 5-minute video has about 750 words (about 1,050 at 7 min). Plain text runs about 1.3 tokens/word on the old tokenizer, plus about 30% on the new one, giving **~1,300 tokens** of plain transcript for 5 minutes.
- **Raw per-word JSON** (`{"w":"hello","s":12.34,"e":12.71}`) costs about 15–20 tokens per word, so **~12–18K tokens** per 5-minute video. This is wasteful and invites timestamp hallucination.
- **Segment-ID format** (phrase/sentence lines like `S017 [62.4–65.1] text`, about 60–100 segments) runs about **2.5–4K tokens** per 5-minute video.
- The fixed system prompt (editorial rules, brand style, few-shot examples) is about 3–5K tokens and can be cached. Output is a JSON cut list (about 300–800 tokens) plus thinking, roughly **~2K output tokens** at low/medium effort.

**Cost per video and per day for one editorial call** (7K input [4K cached system + 3K transcript], 2K output):

| Model | Standard, no cache | Standard + cache | Batch (+cache) | Per day (280), standard+cache | Per month (30 days) |
|---|---|---|---|---|---|
| Haiku 5.5 | ~$0.0017 | ~$0.0013 | ~$0.0007 | ~$0.37 | **~$11–15** |
| Sonnet 5.5 | ~$0.034 | ~$0.026 | ~$0.013 | ~$7.4 | **~$220 (batch ~$110)** |
| Opus 5.5 | ~$0.068 | ~$0.053 | ~$0.026 | ~$14.8 | **~$445 (batch ~$225)** |

- Raw per-word JSON instead of segment IDs adds about 12K input tokens per video, which is about +$0.024 per video on Sonnet 5.5 (+$200/month). This is a second reason to use segment IDs.
- A multi-pass design (for example: pick hook → build cut list → write title/caption/hashtags → self-check) multiplies cost by 2–4x. On Sonnet 5.5 that is still under about $1,000/month.
- Recommended pattern: Haiku 5.5 or Sonnet 5.5 for the bulk editorial pass, with Opus 5.5 reserved for escalations or ambiguous takes. Batch works if same-day turnaround with up to 24h latency is acceptable; use the standard API for videos that need a fast turnaround.
- Caching only applies if the system prompt is byte-identical and meets the minimum cacheable length, and the transcript must come after the cache breakpoint. Running batch jobs back to back keeps the 5-minute cache warm.

### Gaps
- Exact token counts were not measured. Run `count_tokens` on a real transcript to confirm.
- Per-model minimum cacheable prefix for Haiku 5.5 was not confirmed. If it is above about 4K, a short system prompt won't cache.
- Specific rate limits per usage tier were not retrieved. 280–1,000 requests/day is very low volume, so throttling is unlikely to matter.

---

## 2. Can LLMs reliably pick hooks, choose best takes and remove retakes from transcripts? Techniques and vision QC

### Takeaway
Practitioners report good results only when the LLM **selects from IDs of transcript units** (words/segments/sentences), never by emitting timestamps. Code maps IDs back to word timestamps and validates them. I found no published benchmark on retake/mistake detection specifically. Hook selection and retake removal should be treated as needing an eval set and human spot-checks. Vision QC on a few downsampled frames per clip costs only cents per day.

### Cited Findings
- Asking a chat model for "chapters with timestamps" from a pasted transcript "produces great titles and fabricated times". LLMs do not preserve exact timestamps across long inputs — [DEV Community: Auto-generate video chapters without hallucinated timestamps](https://dev.to/masonwritescode/auto-generate-video-chapters-with-whisper-an-llm-without-hallucinated-timestamps-1oej)
- A video-editing agent design gives every speech chunk a stable integer ID, and the model refers only to IDs. Code checks that the IDs exist, rejects duplicates and enforces chronological order, then feeds validation errors back to the model. The render step (FFmpeg trim/atrim + concat) never takes model-generated times — [DEV Community: Build a Video-Editing Agent That Ships](https://dev.to/catalinavidal/build-a-video-editing-agent-that-ships-35f)
- The open-source transcriptcut tool says its AI "only ever return[s] text and sentence picks, never timestamps or edits"; times always come from the transcript's word timestamps — [GitHub: amide-init/transcriptcut](https://github.com/amide-init/transcriptcut)
- RankCut (ACM) treats transcript-based video editing as LLM ranking and extractive summarization over transcript sentences, presented as Premiere Pro markers for editor review — [RankCut, ACM DL](https://dl.acm.org/doi/10.1145/3742413.3789115)
- A practitioner write-up (Sept 2026) builds rough cuts from word-level transcripts with LLMs into DaVinci Resolve timelines — [slhck.info: From Transcripts to Timelines](https://slhck.info/video/2026/09/17/buttercut-davinci-resolve.html)
- Research on video grounding attributes errors to timestamps written as text rather than encoded positionally — [arXiv 2611.33339: Temporal Weight Surgery](https://arxiv.org/html/2611.33339)
- Pairing the LLM with OCR and a voice-activity-detection (VAD) gate reduced video hallucinations in one developer's pipeline — [DEV Community: The eye corrects the ear](https://dev.to/huangchihhungleo/the-eye-corrects-the-ear-fixing-my-llms-video-hallucinations-with-ocr-and-a-vad-gate-1kea)
- **Vision cost (Claude):** image tokens = ⌈width/28⌉ × ⌈height/28⌉. Claude 4.7+ models use a high-resolution tier (max long edge 2,576 px, 4,784 tokens). A 1920×1080 frame costs **2,691 tokens** and a 1000×1000 image 1,296. Up to 600 images per API request on 1M-context models, with a stricter per-image dimension limit above 20 images (stay ≤3,000 px). At Opus 5.5 rates, a 1-megapixel image costs about $5.18 per 1,000 — [Anthropic vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)

### Inferences
- Recommended design: transcribe with word timestamps → group words into numbered segments (and keep word IDs for fine trims) → have the LLM return a JSON schema such as `{hook_segment_ids, keep_segment_ids[], drop: [{id, reason: "retake|filler|false_start"}], title, caption}` via structured outputs → validate in code → snap cuts to word boundaries plus VAD silence, with ~50–150 ms padding → render.
- Retakes in talking-head footage usually look like repeated near-identical sentences. A cheap pre-pass (n-gram/embedding similarity between adjacent segments) can flag candidate retake groups, so the LLM just picks the last or best take in each group. This is more reliable than asking it to find retakes unaided. (My inference; no benchmark found.)
- **Vision QC estimate:** sample 6–8 frames per output clip, downscaled to 540×960 (20×35 = 700 tokens each), for about 5K tokens per clip. Cost: Haiku 5.5 ≈ $0.0005/clip (~$0.15/day); Sonnet 5.5 ≈ $0.01/clip (~$3/day). Useful for black frames, bad crops (face out of the 9:16 frame), and caption overlap or legibility. Deterministic checks (ffprobe duration, loudness, black/freeze detection in FFmpeg) should run first because they cost nothing.

### Gaps
- No quantitative accuracy benchmark was found for LLM hook selection or retake detection on talking-head transcripts. The team should build a 50–100 video eval set with human labels.
- I found no source that compares Claude with other LLMs on this specific task.

---

## 3. Serverless GPU/CPU: Modal, RunPod, Replicate, AWS, Google Cloud Run — pricing, cold starts, daily/monthly estimate

### Takeaway
Self-hosting Whisper for 23 audio-hours/day plus rendering 280 clips on serverless compute costs roughly **$3–10/day (~$100–300/month)**. FFmpeg rendering on CPU dominates, and GPU transcription is cheap because Whisper runs many times faster than realtime on an L4. Per-second billing on Modal, RunPod and Cloud Run makes bursty batch processing efficient. Cold starts range from sub-second (RunPod FlashBoot claim) to about 5 s (Cloud Run L4).

### Cited Findings
**Modal** (late-2026 rates per search snippets; official page not fetched)
- T4 $0.000164/s (~$0.59/h); L4 **$0.000222/s (~$0.80/h)**; A10 $0.000306/s (~$1.10/h); CPU **$0.0000131 per physical core/s** (1 core = 2 vCPU, minimum 0.125 core); memory $0.00000222/GiB/s, billed separately from GPU — [Modal pricing](https://modal.com/pricing); [Modal L4 price article](https://modal.com/blog/nvidia-l4-price-article); [Modal T4 price article](https://modal.com/blog/nvidia-t4-price-article)

**RunPod Serverless**
- Billed per second from worker start to full stop. Flex workers scale to zero; active (always-on) workers get a discount — [RunPod serverless pricing docs](https://docs.runpod.io/serverless/pricing)
- Discount conflict: an older RunPod blog post says 40% for active workers (4090 flex $0.00044/s, active $0.00026/s), while a newer RunPod page advertises 30% — [RunPod blog: serverless pricing update](https://www.runpod.io/blog/serverless-pricing-update); [RunPod serverless](https://www.runpod.io/serverless)
- RunPod claims sub-200 ms cold starts with FlashBoot, and zero cold start on active workers. GPUs from ~$0.58/h (16 GB class) up to B300 — [RunPod serverless API](https://www.runpod.io/serverless-api)

**Google Cloud Run GPUs**
- L4 at **$0.0001867/s (~$0.67/h)** non-zonal, or $0.0002909/s with zonal redundancy. Pay-per-second, but the GPU is billed for the whole instance lifecycle (instance-based billing), and minimum instances bill at full rate when idle — [Cloud Run pricing](https://cloud.google.com/run/pricing)
- Scales to zero. L4 instances with preinstalled drivers start in about 5 seconds. L4 is offered only in limited regions — [Cloud Run GPU docs](https://docs.cloud.google.com/run/docs/configuring/services/gpu); [Google Cloud blog: Cloud Run GPUs GA](https://cloud.google.com/blog/products/serverless/cloud-run-gpus-are-now-generally-available)

**AWS**
- MediaConvert Basic tier pricing per normalized minute depends on output resolution, codec and frame rate. Rates start at $0.0075/min (lowest tier), with volume discounts for more minutes — [AWS MediaConvert pricing](https://aws.amazon.com/mediaconvert/pricing); [AWS M&E blog: tiered pricing](https://aws.amazon.com/blogs/media/optimize-costs-with-tiered-pricing-in-aws-elemental-mediaconvert)
- In an AWS reference solution, a 60-minute 1080p AVC 30 fps job costs $4.23 in MediaConvert (multi-output adaptive bitrate (ABR) ladder, so not comparable to a single output) — [AWS Video on Demand solution cost](https://docs.aws.amazon.com/solutions/latest/video-on-demand-on-aws/cost.html)
- Lambda: $0.20 per million requests — [AWS MediaConvert/Lambda search results]. The per-GB-second price was not retrieved (see Gaps).

### Inferences
**Daily compute estimate (my estimate):**
- **Transcription (self-hosted faster-whisper large-v3 / turbo on an L4):** assuming about 30–70x realtime (not sourced; typical community figures), 23.3 audio-hours means about 0.35–0.8 GPU-hours/day. On Modal L4 that is ~$0.30–0.65/day, plus container CPU/memory and cold-start overhead: **~$0.5–2/day (~$15–60/month)**. Cloud Run L4 is similar (~$0.67/h GPU plus required CPU/memory).
- **Rendering (FFmpeg, 1080×1920 H.264 with burned-in captions, decoding 4K/1080p source):** assuming about 2.5 min of a 4-physical-core container (8 GiB) per clip, cost is about 4 × 150 × $0.0000131 = $0.0079 CPU plus $0.0027 memory ≈ **$0.01/clip ≈ $3/day ≈ $90/month** on Modal. NVENC on an L4 GPU would cut wall time and cost about the same.
- **Optional face-tracking/reframe model (e.g., face detection for 9:16 crop) on GPU:** probably <$1–2/day at this volume.
- **Total serverless compute: ~$4–8/day (~$120–250/month)**, before storage and LLM. With parallel containers, 280 videos can finish in well under an hour of wall-clock time.
- MediaConvert at about $0.0075–0.015 per output minute × 350 min would be ~$2.6–5.3/day. But it is a transcoder, not a compositor: animated captions, smart reframing and overlays would still need FFmpeg or Remotion elsewhere, so it adds little here.
- AWS Batch + Spot EC2 or a single rented GPU or CPU box (e.g., RunPod Pod, Hetzner) can be cheaper at steady 24/7 load. Serverless wins for bursty daily batches.

### Gaps
- Modal's free monthly credits, plan concurrency limits, and regional multipliers could not be verified (site blocked).
- Replicate pricing was not researched in this pass.
- AWS Lambda per-GB-second price and the 15-minute/10 GB limits were not verified this session. Lambda is also poorly suited to GPU or long FFmpeg jobs.
- Exact MediaConvert 1080p AVC Basic-tier multiplier not retrieved.
- Whisper realtime factor on L4 is not sourced. Benchmark it.
- RunPod current L4 serverless per-second rate not found.

---

## 4. Managed transcription APIs: price per hour, word timestamps, speed

### Takeaway
For 700 audio-hours/month, managed STT ranges from about **$28/month (Groq Whisper turbo)** to about **$100–250/month (AssemblyAI, Deepgram, OpenAI)**. All of these are cheap compared with the labor saved. Groq is cheapest. Deepgram and AssemblyAI give polished word timestamps, diarization and filler-word handling.

### Cited Findings
- **Groq `whisper-large-v3-turbo`: $0.04/audio-hour.** Minimum 10 s billed per request. Whisper large-v3 costs $0.111/h; Distil-Whisper $0.02/h — [Groq model docs](https://console.groq.com/docs/model/whisper-large-v3-turbo); [Groq blog](https://groq.com/whisper-large-v3-turbo-now-available-on-groq-combining-speed-quality-for-speech-recognition/)
- Groq ran Whisper large-v3 at a 164x speed factor in an Artificial Analysis benchmark — [Groq blog](https://groq.com/groq-runs-whisper-large-v3-at-a-164x-speed-factor-according-to-new-artificial-analysis-benchmark/)
- **Deepgram Nova-3 pre-recorded: ~$0.0043/min ($0.258/h) pay-as-you-go**, $0.0036/min on the Growth plan. Multilingual $0.0052/min. Diarization add-on ~$0.002/min. Third-party sources conflict (one says $0.0048) — [Deepgram pricing](https://deepgram.com/pricing); [Gladia: Deepgram pricing](https://gladia.io/blog/deepgram-pricing); [markaicode](https://markaicode.com/pricing/deepgram-pricing/)
- **AssemblyAI:** Universal-2 ~$0.15/h; Universal-3.5 Pro ~$0.21/h (Oct 2026). A Nov 2026 AssemblyAI blog lists Universal-3.6 Pro at $0.30/h. Sources conflict, so confirm on the official page — [AssemblyAI pricing](https://www.assemblyai.com/pricing); [AssemblyAI blog: STT API pricing](https://assemblyai.com/blog/speech-to-text-api-pricing); [Dupple: AssemblyAI pricing](https://dupple.com/learn/assemblyai-pricing)
- **OpenAI:** `whisper-1` / `gpt-4o-transcribe` ~$0.006/min ($0.36/h). A newer `gpt-transcribe` is reported at $0.0045/min. One source says whisper-1 is the only OpenAI model with `timestamp_granularities` (word timestamps), and another reports the older models migrating to gpt-transcribe on Feb 26, 2027 — [OpenAI gpt-4o-transcribe docs](https://developers.openai.com/api/docs/models/gpt-4o-transcribe); [OpenAI whisper-1 docs](https://developers.openai.com/api/docs/models/whisper-1); [OpenAI gpt-transcribe docs](https://developers.openai.com/api/docs/models/gpt-transcribe); [Activepieces: Whisper pricing 2026](https://www.activepieces.com/blog/openai-whisper-api-pricing-per-minute-rates-2026.md)

### Inferences
Monthly cost at 700 audio-hours (23.3 h/day):

| Service | Rate | Per day | Per month |
|---|---|---|---|
| Groq whisper-large-v3-turbo | $0.04/h | ~$0.93 | **~$28** |
| Self-hosted Whisper on Modal L4 (est.) | — | ~$0.5–2 | ~$15–60 |
| AssemblyAI Universal-2 | $0.15/h | ~$3.50 | ~$105 |
| AssemblyAI Universal-3.5 Pro | $0.21/h | ~$4.90 | ~$147 |
| Deepgram Nova-3 (Growth / PAYG) | $0.216–0.258/h | ~$5.0–6.0 | ~$151–181 |
| OpenAI gpt-transcribe / whisper-1 | $0.27–0.36/h | ~$6.3–8.4 | ~$189–252 |

- With 5-minute files, every service returns a transcript in seconds to tens of seconds, so throughput is not a bottleneck.
- Whisper-family models tend to drop filler words and repeated false starts, which hides retakes from the LLM. For retake and filler detection, choose a model or setting that preserves disfluencies (Deepgram and AssemblyAI expose filler-word options). This needs verification per vendor.

### Gaps
- Groq word-level timestamp support (`timestamp_granularities=["word"]`) was not verified this session.
- Official Deepgram and AssemblyAI pricing pages could not be fetched directly. Figures are from search snippets and third parties.
- Whether gpt-4o-transcribe / gpt-transcribe return word timestamps is unconfirmed.

---

## 5. Storage, transfer and home upload bandwidth

### Takeaway
**Upload bandwidth, not cloud cost, is the binding constraint.** 280 phone videos/day is about **84 GB/day at 1080p HEVC** or about **240 GB/day at 4K HEVC** (about 525 GB/day if 4K H.264). A typical 20–50 Mbps home upload can't move 4K originals daily. Shoot 1080p, transcode or proxy locally, or upload audio first. Storage is cheap: Cloudflare R2 (zero egress) is about $25–110/month depending on retention.

### Cited Findings
- iPhone 4K/30 fps HEVC is about **170 MB/min**; 1080p/30 HEVC about **60 MB/min**. H.264 is roughly 2x (4K30 H.264 ≈ 375 MB/min). Some sources quote higher figures (~400 MB/min for 4K30 HEVC) — [VideoProc: iPhone video size per minute](https://videoproc.com/iphone-video-processing/iphone-video-size-per-minute.htm); [iMore: 4K storage](https://www.imore.com/how-shoot-trim-edit-and-share-4k-video-iphone); [PhoneArena: HEVC savings](https://www.phonearena.com/news/Heres-how-much-space-Apples-new-HEVC-video-format-saves-on-an-iPhone-8_id98212)
- **Cloudflare R2:** $0.015/GB-month Standard, **$0 internet egress**, Class A $4.50/M ops, Class B $0.36/M. Infrequent Access $0.01/GB-month with a $0.01/GB retrieval fee and 30-day minimum — [Infratally: R2 vs S3 vs B2 2026](https://infratally.com/articles/cloudflare-r2-vs-aws-s3-vs-backblaze-b2-2026/); [Mecanik: R2 pricing explained](https://mecanik.dev/en/posts/cloudflare-r2-pricing-explained-real-costs-vs-s3-and-backblaze/)
- **AWS S3 Standard:** about $0.023/GB-month; internet egress about $0.09/GB after the first 100 GB — [DEV: R2 vs S3 vs B2 for indie hackers 2026](https://dev.to/devtoolpicks/cloudflare-r2-vs-aws-s3-vs-backblaze-b2-for-indie-hackers-in-2026-h56); [tech-insider: R2 vs S3 vs B2 2026](https://tech-insider.org/cloudflare-r2-vs-s3-vs-backblaze-b2-2026)
- **Backblaze B2:** about $0.006/GB-month ($6.95/TB-month cited). Free egress up to 3x stored data per month, then $0.01/GB. Free egress to Bandwidth Alliance partners, including Cloudflare — [Infratally](https://infratally.com/articles/cloudflare-r2-vs-aws-s3-vs-backblaze-b2-2026/); [getdeploying: Backblaze vs Cloudflare](https://getdeploying.com/backblaze-vs-cloudflare)

### Inferences
**Daily ingest volume (280 × 5 min = 1,400 raw minutes):**

| Capture format | GB/day | Hours to upload @20 Mbps | @50 Mbps | @100 Mbps | @1 Gbps (ideal) |
|---|---|---|---|---|---|
| 1080p30 HEVC (~60 MB/min) | ~84 | ~9.3 | ~3.7 | ~1.9 | ~0.2 |
| 4K30 HEVC (~170 MB/min) | ~238 | ~26 (impossible) | ~10.6 | ~5.3 | ~0.5 |
| 4K30 H.264 (~375 MB/min) | ~525 | ~58 | ~23 | ~11.7 | ~1.2 |

(Calculation: GB × 8,000 / Mbps / 3,600. Real throughput is usually 70–90% of the plan speed.)

- Mitigations:
  1. Record at 1080p (the output is 1080×1920 anyway; a 9:16 crop from 1080p landscape gives only about 608 px width, so shoot **vertical 1080p** or 4K only if reframing from landscape).
  2. Run a local pre-transcode or proxy (e.g., HEVC 1080p at ~6–8 Mbps).
  3. Upload audio first (about 5 MB per 5-minute file) so transcription and LLM decisions run while video uploads.
  4. Upload continuously through the day instead of in one burst.
  5. Alternatively, transcode and cut only the selected ranges locally, uploading just the ~75 s segments (~25–30 GB/day).
- **Output volume:** 280 clips × 75 s × ~10 Mbps ≈ 94 MB each ≈ **~26 GB/day**.
- **Storage cost (R2 Standard):** 1080p HEVC with 30-day retention ≈ 2.5 TB → ~$38/month; 4K HEVC with 30-day retention ≈ 7.1 TB → ~$107/month; 7-day retention on 4K ≈ 1.7 TB → ~$25/month. B2 is about 60% cheaper for archives; S3 costs about 50% more and adds $0.09/GB egress for downloads (26 GB/day output ≈ $70/month egress on S3, $0 on R2).
- Ingress (upload) into R2, S3 and B2 is free; the cost is per-request operations, which are negligible at about 1,000 objects/day.

### Gaps
- Google Drive: pricing and API upload limits were not verified this session. A ~750 GB/day per-user upload cap is commonly cited but unconfirmed here, and it would be tight for 4K H.264. Drive is also a poor fit as a pipeline object store (API quotas, no native event triggers comparable to R2/S3).
- Typical US home upload speeds were not sourced. The 20/50/100 Mbps columns are illustrative.
- Newer iPhone or Android bitrates (e.g., iPhone 15–17 4K30 HEVC) may differ from the older Apple-cited ~170 MB/min. Measure on the actual devices.

---

## Rough all-in monthly cost (assumption-laden roll-up for the report writer)
- LLM editorial (Sonnet 5.5, cached, 1–2 passes): ~$110–450 (Haiku 5.5: ~$10–30; Opus 5.5 batch: ~$225–450)
- Vision QC (Haiku–Sonnet): ~$5–90
- Transcription: ~$28 (Groq) to ~$180 (Deepgram)
- Render compute (serverless CPU/GPU): ~$100–250
- Storage (R2, 30-day retention): ~$40–110
- **Total: roughly $300–1,000/month (~$1–3.50 per 280-video day... i.e., about $0.04–0.12 per finished short)**, excluding developer time, failures/retries, and any human review.
