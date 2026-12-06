# Self-built automated talking-head shorts pipeline: tools and realistic throughput (280 videos/day, ~23 h raw/day)

Research date: 2026-12-06. Network note: several primary sources could not be fetched from this session (auto-editor.com, huggingface.co, remotion.dev, docs.nvidia.com, notes.billmill.org were blocked). Where a fact comes only from a search-engine snippet of those pages, that is flagged as "(snippet)". GitHub READMEs were fetched directly. Few benchmarks carry dates; flagged where known.

Workload math used throughout (inference, from the brief): 280 videos x 3-7 min raw = ~23 h raw = ~82,800 s of audio/video to analyze per day. Output: 280 x 45-90 s = ~3.5-7 h of finished 1080x1920 video per day (~5.25 h at the midpoint, i.e. ~567,000 frames at 30 fps).

## 1. Speech-to-text with word-level timestamps (engines, speed, accuracy, filler words)

### Takeaway
On Apple Silicon the fastest local options are Parakeet (via parakeet-mlx or FluidAudio Core ML) and mlx-whisper with large-v3-turbo. Parakeet-TDT-0.6B-v3 runs at about 73x realtime on an M3 Max, so a full day of 23 h of audio would take roughly 20 min of ASR. Whisper-family models are slower, but they handle more languages and offer better filler-word options. Transcription is not the bottleneck at this volume. For um/uh detection, plain Whisper tends to drop fillers. CrisperWhisper is built to keep them and has the best timestamp accuracy found, but its weights are non-commercial only.

### Cited Findings
**Apple Silicon speed**
- On a MacBook Pro M4 (24 GB), a community benchmark of the "large" model class gave these average times on the same short clip (clip length and date not stated): fluidaudio-coreml (parakeet-tdt-0.6b-v2) 0.19 s; parakeet-mlx (parakeet-tdt-0.6b-v2) 0.50 s; mlx-whisper (whisper-large-v3-turbo) 1.02 s; insanely-fast-whisper (turbo) 1.13 s; whisper.cpp (large-v3-turbo-q5_0) 1.23 s; lightning-whisper-mlx 1.82 s; WhisperKit (large-v3) 2.22 s; whisper-mps 5.37 s; faster-whisper (turbo, CPU only on Mac) 6.96 s. — [mac-whisper-speedtest README](https://github.com/anvanvan/mac-whisper-speedtest)
  - Relative to each other: Parakeet Core ML is about 5x faster than mlx-whisper turbo. faster-whisper has no Metal backend, so on a Mac it is about 7x slower than mlx-whisper.
- The Sonic Speech benchmark measured parakeet-tdt-0.6b-v3 on an Apple M3 Max 64 GB (macOS Sequoia, MLX 0.30.4):
  - fp: 73x RTFx, 3,002 MB peak memory.
  - INT8: 95x RTFx. The authors say INT8 has "zero WER loss, 40% smaller, 30% faster."
  - INT4: 98x RTFx.
  - This is a third-party (vendor) benchmark; MLX 0.30.4 places it around early 2026. — [sonic-speech README on Hugging Face (snippet)](https://huggingface.co/spaces/sonic-speech/README/blob/main/README.md)
- parakeet-mlx is an MLX implementation of NVIDIA Parakeet for Apple Silicon and defaults to mlx-community/parakeet-tdt-0.6b-v3. An older README said only that RTFx is "MUCH higher than 1". — [parakeet-mlx on PyPI (snippet)](https://pypi.org/project/parakeet-mlx/)
- A January 2026 blog benchmark (Bill Mill) found mlx_whisper 2.0x faster than whisper.cpp on large-v3-turbo. The hardware was not visible in the snippet. — [notes.billmill.org, Jan 2026 (snippet)](https://notes.billmill.org/dev_blog/2026/01/updated_my_mlx_whisper_vs._whisper.cpp_benchmark.html)
- In a November 2024 report, an M4 Max transcribed an audio file with Whisper V3 Turbo under MLX in 2:29 at about 25 W, roughly half the time of an NVIDIA Ampere GPU. The file length was not given, so no realtime factor can be derived. — [MacTech, Nov 2024](https://www.mactech.com/2024/11/13/apples-m4-max-accomplished-an-audio-transcode-with-whisper-v3-turbo-in-half-the-time-of-nvidias-ampere/amp/)
- whisper.cpp on Apple Silicon:
  - Metal: inference can run fully on the GPU, and the project calls Apple Silicon a "first-class citizen."
  - Core ML: puts the encoder on the Neural Engine (build with `-DWHISPER_COREML=1`) and is ">3x faster than CPU-only."
  - ANEForge: a newer path claimed to be about 2x faster than the Core ML encoder for tiny through medium models.
  - First run on Core ML is slow while the model compiles.
  - Model sizes: large is 2.9 GiB on disk and needs ~3.9 GB of memory. — [whisper.cpp README](https://github.com/ggml-org/whisper.cpp)

**NVIDIA GPU speed**
- faster-whisper README benchmark: 13-minute audio, large-v2, RTX 3070 Ti 8 GB, beam 5.
  - | Implementation | Setting | Time | Realtime factor | VRAM |
    |---|---|---|---|---|
    | openai/whisper | fp16 | 2m23s | ~5.5x | 4.7 GB |
    | whisper.cpp | Flash Attention | 1m05s | — | — |
    | faster-whisper | fp16 | 1m03s | ~12x | — |
    | faster-whisper | fp16, batch 8 | 17s | ~46x | 6.1 GB |
    | faster-whisper | int8, batch 8 | 16s | ~49x | 4.5 GB |
  - Realtime factors were computed by me from the published times. — [faster-whisper README](https://github.com/SYSTRAN/faster-whisper)
- On an RTX 2080 Ti 11 GB, faster-whisper large-v3-turbo fp16 transcribed the same 13-minute clip in 19.2 s (~41x realtime), versus 2m23s for openai/whisper-large-v3. — [deepdml HF discussion (snippet)](https://huggingface.co/deepdml/faster-whisper-large-v3-turbo-ct2/discussions/3)
- WhisperX claims "70x realtime with large-v2" using batched faster-whisper. It needs under 8 GB of GPU memory with large-v2 at beam 5, and the default batch_size is 16. — [WhisperX README](https://github.com/m-bain/whisperX)
- NVIDIA reports parakeet-tdt-0.6b RTFx of 2940 on the HF Open ASR leaderboard at batch size 128 (datacenter GPU, batch-throughput number). parakeet-tdt-0.6b-v3 averages 6.34% WER on the Open ASR leaderboard. — [NVIDIA NGC Parakeet collection (snippet)](https://catalog.ngc.nvidia.com/orgs/nvidia/-/collections/parakeet-tdt-0.6b/-); [NGC container page (snippet)](https://catalog.ngc.nvidia.com/orgs/nim/nvidia/containers/parakeet-0.6b-tdt/-)
  - Parakeet outputs word-, character- and segment-level timestamps when called with `timestamps=True`.
  - Licence sources conflict: the model card says "NVIDIA open model licence", while the NGC container says CC-BY-4.0. — [NVIDIA model card (snippet)](https://build.nvidia.com/nvidia/parakeet-tdt-0_6b-v2/modelcard)
- No T4/L4/A10/A100/H100-specific Whisper realtime-factor tables were retrievable in this session (see Gaps).

**Timestamps and silence handling**
- Whisper's native timestamps are utterance-level and "can be inaccurate by several seconds" (per WhisperX). — [WhisperX README](https://github.com/m-bain/whisperX)
- WhisperX gets word timings by forced alignment with a phoneme wav2vec2 model.
  - Alignment models are language-specific; defaults exist for en, fr, de, es and it.
  - Words with characters missing from the aligner's dictionary (e.g. "2014.", "£13.60") get no timestamp.
  - Overlapping speech is handled poorly.
  - Optional Numba speeds up alignment 30-100x. — [WhisperX README](https://github.com/m-bain/whisperX)
- faster-whisper word timestamps:
  - Turned on with `word_timestamps=True` and read from `segment.words` (start, end, word).
  - Its Silero VAD filter only removes silences over 2 s by default; this is tunable, e.g. `min_silence_duration_ms=500`.
  - VAD is on by default in batched mode. — [faster-whisper README](https://github.com/SYSTRAN/faster-whisper)
- whisper.cpp word timestamps:
  - Word-level timestamps are "experimental" via `-ml 1`; `-owts` produces karaoke-style output.
  - Built-in Silero VAD (`--vad`) comes with tunable min-silence, speech-pad and threshold settings. — [whisper.cpp README](https://github.com/ggml-org/whisper.cpp)

**Filler words (um/uh)**
- CrisperWhisper (nyrahealth) defaults to verbatim mode, which keeps fillers ("[um]", "[uh]"), repetitions, false starts and events like "[laughter]". — [CrisperWhisper README](https://github.com/nyrahealth/CrisperWhisper)
  - An "intended" (clean) mode is also available, and `transcribe_dual` returns both transcripts in one pass.
  - Disfluency F1 averaged over 10 languages: 93.5 (2.0 Pro) and 87.8 (2.0), versus ElevenLabs Scribe v2 at 79.2 and Deepgram Nova-3 at 37.8. This is the vendor's own benchmark.
  - Word-boundary mean absolute error on TIMIT: 29.6 ms for CrisperWhisper 2.0 vs 64.8 ms for WhisperX. It is about 41 ms on conversational speech.
  - Speed: runs on CTranslate2 with speculative decoding (1.3-1.4x faster); a turbo size is offered.
  - **Licence:** the code is MIT, but the model weights carry a Nyra Health non-commercial research licence. Commercial use, such as a monetized affiliate channel, requires a separate licence.

### Inferences
- **Daily ASR time on one Mac:** at 73-95x RTFx (Parakeet v3, M3 Max), 82,800 s of audio takes about 870-1,130 s, i.e. ~15-19 min. Even at a conservative 20x (Whisper turbo class), it would take ~70 min. ASR is not the bottleneck.
- **Engine choice:**
  - Parakeet v3 (English and European languages) is the fastest.
  - mlx-whisper turbo plus a forced-alignment pass gives broader language support.
  - CrisperWhisper is the best at catching fillers but would need a commercial licence.
- **Filler removal:** plain Whisper and Parakeet tend to normalize away "um/uh", so filler cutting cannot rely on the transcript alone. Options are (a) a verbatim model (CrisperWhisper), or (b) cutting any audio-energy region that has no aligned word.
- **Cloud vs Mac:** on a cloud GPU, batched faster-whisper/WhisperX (~45-70x on mid-range GPUs) or NeMo Parakeet (thousands of x in large batches) would transcribe 23 h in minutes. For ASR alone, cloud offers little advantage over one M-series Max at this volume.

### Gaps
- No verified realtime factor for mlx-whisper turbo on M1/M2/M3/M4 Pro/Max (the clip length in the M4 speedtest is unstated).
- No retrieved T4/L4/A10/A100/H100 Whisper or Parakeet RTF tables (the HF Open ASR leaderboard and NVIDIA docs were blocked).
- No published timestamp-accuracy numbers for Parakeet or mlx-whisper word timestamps.

## 2. Silence/filler cutting tools and avoiding choppy cuts / A/V desync

### Takeaway
auto-editor is the standard open-source jump-cut tool. It cuts by loudness or motion, adds 0.2 s of padding by default, and can export to NLE timelines. For "near-zero gaps" you would lower the margin to roughly 0.03-0.1 s rather than 0. A transcript-driven cut list (word timestamps) gives cleaner cuts than pure loudness. To keep lip sync, cut audio and video with the same timestamps in one filter graph and re-encode, rather than stream-copying.

### Cited Findings
- auto-editor edit methods:
  - Default is `audio` with threshold 0.04 across all streams.
  - `motion` (e.g. `motion:threshold=0.02`) cuts low-motion sections.
  - Methods can be combined with `or`, set per track, or given thresholds in dB (e.g. `audio:-19dB`). — [auto-editor GitHub](https://github.com/WyattBlue/auto-editor)
- auto-editor margins: `--margin` defaults to 0.2 s of padding on each side and can differ per side (e.g. `0.3s,1.5sec`). — [auto-editor GitHub](https://github.com/WyattBlue/auto-editor)
- auto-editor speed control: silent sections can be sped up (e.g. `speed:1.5`) instead of being cut. — [auto-editor GitHub](https://github.com/WyattBlue/auto-editor)
- auto-editor exports: Premiere, DaVinci Resolve, Final Cut Pro, ShotCut, Kdenlive, CMX 3600 EDL, or a clip sequence. — [auto-editor GitHub](https://github.com/WyattBlue/auto-editor)
- auto-editor is now written in Nim. The README gives no speed claims. — [auto-editor GitHub](https://github.com/WyattBlue/auto-editor)
- Using faster-whisper/whisper.cpp VAD as a cut signal: VAD exposes speech-pad and min-silence parameters, which serve the same purpose as auto-editor's margin. — [whisper.cpp README](https://github.com/ggml-org/whisper.cpp); [faster-whisper README](https://github.com/SYSTRAN/faster-whisper)
- vidpipe (open source) uses Whisper word timestamps for "AI silence removal capped at 20%", i.e. a guardrail against over-cutting. — [vidpipe on GitHub (snippet)](https://github.com/htekdev/vidpipe)

### Inferences
These come from general ffmpeg/editing practice; no primary source was fetched for them in this session.
- **Stream copy (`-c copy`) is unsafe here.** It can only cut cleanly on keyframes, typically every 1-4 s in phone or camera footage. Talking-head jump cuts every few seconds would produce frozen or garbage frames and drifting audio.
- **Use a single re-encoding filter graph instead.** Apply `trim`/`atrim` pairs (or `select`/`aselect` with the same expression) and then `concat` with `v=1:a=1`. At 30 fps that is frame-accurate to 33 ms.
- **Snap cuts to frame boundaries.** Round each cut point to a frame boundary and apply the identical rounded value to the audio. This keeps sync from drifting.
- **Avoid audio pops.** Add 5-20 ms audio fades (`afade`) or crossfades at each joint.
- **Keep a margin.** Even for a "near-zero gap" style, keep about 30-80 ms of pre-roll before word onsets. With zero margin, plosives and breaths get clipped and the result sounds choppy.
- **Use word boundaries, not loudness alone.** Merging word timestamps (keep spans covering words, drop gaps above ~150-250 ms and filler tokens) avoids cutting mid-word in quiet trailing syllables, which loudness thresholds tend to do.
- **Handle variable frame rate.** Phone footage is often VFR. Converting to constant frame rate (`-r 30` / `fps=30`) in the same pass prevents sync drift after concatenation.
- **Speed is not a concern.** Silence detection over the audio track (auto-editor audio method, ffmpeg `silencedetect`, or VAD) only decodes audio, so it should take a few seconds per 5-minute file. The re-encode dominates.

### Gaps
- No published auto-editor throughput benchmark (auto-editor.com docs were blocked).
- No measured comparison of "choppiness" between loudness-based and transcript-based cutting was found.

## 3. Rendering: VideoToolbox on Mac vs NVENC; encode speed for 1080x1920; parallel jobs

### Takeaway
Hardware H.264/HEVC encoding on Apple Silicon is reported at hundreds of fps for 1080p, sometimes up to ~1,000 fps, but the evidence is anecdotal and mostly from M1/M2 Pro. An M4 Max has two video encode engines versus one on the M4 Pro, which roughly doubles parallel hardware-encode capacity. In practice, decode, scaling and caption burn-in will usually limit speed before the encoder does. On NVIDIA, consumer GeForce cards cap concurrent NVENC sessions (5 per system in recent drivers), while datacenter cards are limited only by resources.

### Cited Findings
**Apple Silicon (VideoToolbox)**
- M1, 2021 FFmpeg-user list: h264_videotoolbox raised transcode speed from 2.61x to 6.74x realtime versus software. Resolution was not stated. — [FFmpeg-user list, Oct 2021](https://ffmpeg.org/pipermail/ffmpeg-user/2021-October/053727.html)
- M2 Pro, Dec 2023: HEVC VideoToolbox transcoding of 720p and 1080p ran above 200 fps. — [Tao of Mac, Dec 2023](https://taoofmac.com/space/notes/2023/12/03/1900)
- M1 user report: about 1,000 fps with VideoToolbox H.264, but with visibly worse quality than x264 "fast" (~250 fps). — [Topaz community thread (snippet)](https://community.topazlabs.com/t/hardware-encoding-on-m1-macs/38833)
- VideoToolbox quality vs software encoding is discussed in HandBrake's technical docs. — [HandBrake VideoToolbox docs](https://handbrake.fr/docs/en/1.9.0/technical/video-videotoolbox.html)
- M4 Max has two video encode engines and two ProRes encode/decode engines; M4 Pro has one of each. — [Apple newsroom, Oct 2024](https://www.apple.com/newsroom/2024/10/apple-introduces-m4-pro-and-m4-max/); [MacBook Pro tech specs](https://apple.com/uk/macbook-pro/specs)

**NVIDIA (NVENC)**
- Concurrent-session caps on consumer GPUs: NVIDIA raised the limit from 3 to 5 concurrent NVENC encodes. Docs for some SDK versions cite 8 for "non-qualified" GPUs. — [Tom's Hardware](https://www.tomshardware.com/news/nvidia-increases-concurrent-nvenc-sessions-on-consumer-gpus); [NVENC Application Note (snippet)](https://docs.nvidia.com/video-technologies/video-codec-sdk/13.0/nvenc-application-note/)
- Qualified (datacenter/pro) GPUs are limited only by system resources. — [NVENC Application Note (snippet)](https://docs.nvidia.com/video-technologies/video-codec-sdk/13.0/nvenc-application-note/)
- The RTX 6000 Ada and L40 have 3 NVENC engines enabled; the RTX 4090 has 2. — [Tom's Hardware](https://www.tomshardware.com/news/nvidia-increases-concurrent-nvenc-sessions-on-consumer-gpus)
- NVIDIA publishes "indicative" fps per NVENC engine by preset. Aggregate throughput is that figure multiplied by the number of engines, and only applies when running multiple sessions. — [NVENC Application Note (snippet)](https://docs.nvidia.com/video-technologies/video-codec-sdk/13.0/nvenc-application-note/)
- A100 and H100 (SXM) are compute GPUs; their NVENC availability is limited or absent. I could not verify this in this session, so check the NVIDIA support matrix before choosing them for encoding. (Unverified; flagged.)

### Inferences
- **Total frames:** 567k frames/day at 1080x1920, 30 fps.
- **Encode time on one M4 Max:**
  - At a conservative 150-300 fps aggregate end-to-end (decode, crop/scale, burned captions, overlays, hardware encode), that is roughly 30-60 min per day.
  - At ~100 fps (heavy overlays or software x264), it is ~1.6 h.
- **How many parallel jobs:**
  - Running 3-6 ffmpeg jobs at once on a Max-class chip is a sensible start. Two hardware encoders plus many CPU cores handle filtering and libass rendering.
  - Benchmark by adding jobs until total fps stops rising.
  - Pro-class chips (one encoder) should get about half the encode concurrency.
- **Use hardware decode too.** Decode with `-hwaccel videotoolbox` on Mac and `-hwaccel cuda` on NVIDIA, so the CPU stays free for filters.
- **Quality settings:**
  - VideoToolbox H.264 needs bitrate targeting (e.g. 6-10 Mbps for 1080x1920) or `-q:v` on newer ffmpeg to look acceptable.
  - Platforms re-encode uploads anyway, so hardware-encode quality is adequate for shorts.

### Gaps
- No verified fps for h264_videotoolbox/hevc_videotoolbox at 1080x1920 on M3/M4 chips.
- No retrieved NVENC H.264 fps tables for T4/L4/A10 (NVIDIA docs blocked).

## 4. Captions and asset overlays: Remotion (incl. Lambda), MoviePy, ffmpeg ASS; speed tradeoffs

### Takeaway
For volume, burning ASS subtitles with ffmpeg/libass is the fastest path. Libass handles karaoke-style word highlighting, and an ffmpeg `overlay` filter adds b-roll and PNG assets, all in the same encode as the cuts. Remotion gives the richest animated captions through React templates, but it renders every frame in headless Chromium. That is much slower locally, though its Lambda mode can parallelize one video across up to 200 functions. MoviePy is easy to script but has a reputation for slow, Python-bound rendering (no fetched benchmark).

### Cited Findings
**Remotion**
- Local concurrency means how many browser tabs render in parallel. Remotion recommends `npx remotion benchmark` to find the best setting. — [Remotion concurrency docs (snippet)](https://remotion.dev/docs/terminology/concurrency)
- Lambda concurrency is frameCount / framesPerLambda. framesPerLambda defaults to at least 20, and the maximum concurrency is 200. Too much concurrency gives diminishing returns, and can be slower or crash because of orchestration overhead. — [Remotion Lambda optimizing speed (snippet)](https://remotion.dev/docs/lambda/optimizing-speed); [Remotion Lambda concurrency (snippet)](https://www.remotion.dev/docs/lambda/concurrency)
- Remotion example: an 80 s video rendered in 15 s on Lambda (vendor example). Since v4.0.130, "the longer the video, the higher the speedup." — [Remotion blog: faster Lambda (snippet)](https://www.remotion.dev/blog/faster-lambda); [remotion.dev/lambda (snippet)](https://remotion.dev/lambda)

**Other caption tools**
- Captacity (unconv) adds Whisper-based automatic captions with MoviePy. — [captacity GitHub](https://github.com/unconv/captacity)
- whisper.cpp `-owts` generates karaoke-style word-highlight video output directly. — [whisper.cpp README](https://github.com/ggml-org/whisper.cpp)

### Inferences
- **ffmpeg ASS route:**
  - Generate a `.ass` file from word timestamps after cut-time remapping. Each word's time must be shifted by the total removed duration before it.
  - Style it with per-word `\k` karaoke tags or one event per word for the "pop" style.
  - Burn it with `-vf subtitles=file.ass` in the same pass as trim/concat, crop to 9:16, and overlay b-roll.
  - This adds little cost (libass on CPU) and needs no second encode.
- **Remotion route:**
  - Use Remotion only for heavily animated templates.
  - Locally, Chromium frame capture is far slower than ffmpeg filters, so expect it to become the bottleneck at 280 videos/day on one Mac.
  - Lambda moves that work to AWS (AWS cost plus a Remotion company licence for commercial teams).
  - A hybrid works: render only caption/graphics layers with Remotion as transparent ProRes 4444 or WebM, then composite in ffmpeg.
- **B-roll overlays:** timed `overlay=enable='between(t,a,b)'` filters keyed to transcript keywords. Asset selection, whether by an LLM choosing from a tagged library or by stock search, is a separate step from rendering.

### Gaps
- No fetched Remotion local render fps or Lambda cost-per-minute numbers (remotion.dev cost pages were blocked).
- No measured MoviePy vs ffmpeg speed comparison was found.

## 5. Existing open-source end-to-end projects

### Takeaway
Several open-source "AI shorts" repos exist. Most are clip-from-long-video highlight extractors (LLM picks moments, then face-tracked 9:16 crop, then captions), not batch jump-cut editors for short talking-head takes. The closest fit is vidpipe (word-timestamp silence removal plus karaoke captions). Most depend on paid APIs (OpenAI, Gemini, Groq, fal.ai, Copilot) for the AI steps.

### Cited Findings
- **OpenShorts (mutonby):** MIT licence; clip generator, face-tracked crop, captions and talking-head generation. Some self-hosted features call fal.ai (paid). — [openshorts GitHub](https://github.com/mutonby/openshorts); [mcpservers listing (snippet)](https://mcpservers.org/servers/mutonby/openshorts)
- **AI-Youtube-Shorts-Generator (SamurAIGPT / Anil-matcha):** Whisper transcription plus a GPT-class model picks highlights, then a face-centered vertical crop; needs ffmpeg. — [GitHub](https://github.com/SamurAIGPT/AI-Youtube-Shorts-Generator)
- **vidpipe (htekdev):** Whisper word timestamps, AI silence removal capped at 20%, karaoke captions; its AI features need a GitHub Copilot subscription. — [vidpipe GitHub](https://github.com/htekdev/vidpipe)
- **ClippedAI (Shaarav4795):** built on the clipsai library plus FFmpeg; uses Groq for titles. — [ClippedAI GitHub](https://github.com/Shaarav4795/ClippedAI)
- **opensource-clipping (NaufalRizqullah):** Whisper plus Gemini; cuts boring or silent parts. — [GitHub](https://github.com/NaufalRizqullah/opensource-clipping)
- **Captacity:** captions only (Whisper plus MoviePy). — [GitHub](https://github.com/unconv/captacity)
- **Other generators:** short-video-maker (gyoridavid) and ShortGPT are TTS/stock-footage generators, not editors of real talking-head footage. — [short-video-maker README (snippet)](https://unpkg.com/short-video-maker@1.3.0/README.md); [ShortGPT GitHub](https://github.com/amsator/ShortGPT)
- **Topic listing:** GitHub topic "shorts-maker". — [GitHub topics](https://github.com/topics/shorts-maker)

### Inferences
- No repo found does exactly "batch 280 short takes: jump-cut, then captions, then b-roll" with a headless queue.
- The realistic path is a custom orchestrator, a few hundred lines of Python, combining:
  - parakeet-mlx or mlx-whisper,
  - cut-list logic,
  - ASS generation,
  - one ffmpeg render per video,
  - optionally auto-editor for the first-pass cut list,
  - a job queue (process pool, 3-6 workers).
- vidpipe and Captacity are useful code references.

### Gaps
- Activity, maintenance status and star counts for these repos were not verified in this session.

## 6. Estimated total pipeline time for 280 videos/day on one M-series Mac

### Takeaway
On one M4 Max (or M3 Max), a well-built ffmpeg-centric pipeline should process the full 23 h of raw footage in roughly 1.5-3 hours of machine time per day. This is an estimate built from the component benchmarks above, not a measured end-to-end figure. ASR is ~15-60 min, cutting analysis is minutes, and render is ~0.5-1.5 h. A Remotion-local caption pipeline could push this to many hours. The practical bottlenecks are I/O (ingesting ~23 h of raw footage, likely 100-300+ GB/day for 1080p/4K phone video) and human QA/asset decisions, not compute.

### Cited Findings (inputs)
- Parakeet v3 on M3 Max: 73x RTFx (95x INT8). — [sonic-speech (snippet)](https://huggingface.co/spaces/sonic-speech/README/blob/main/README.md)
- On M4, mlx-whisper turbo is ~2x slower than parakeet-mlx and ~5x slower than Parakeet Core ML on the same clip. — [mac-whisper-speedtest](https://github.com/anvanvan/mac-whisper-speedtest)
- Hardware 1080p encoding on Apple Silicon runs at hundreds of fps (anecdotal; M1/M2 Pro, 2021-2023). — [Tao of Mac, 2023](https://taoofmac.com/space/notes/2023/12/03/1900); [FFmpeg-user, 2021](https://ffmpeg.org/pipermail/ffmpeg-user/2021-October/053727.html)
- M4 Max has 2 video encode engines; M4 Pro has 1. — [Apple newsroom](https://www.apple.com/newsroom/2024/10/apple-introduces-m4-pro-and-m4-max/)

### Inferences (estimate table, M4 Max class, all derived)
| Stage | Daily work | Assumed rate | Est. time/day |
|---|---|---|---|
| Audio extract and silence/VAD analysis | 82,800 s audio | audio-only decode, very fast | ~5-15 min (parallel) |
| ASR plus word timestamps (Parakeet v3 MLX) | 82,800 s | 73-95x RT | ~15-19 min |
| ASR alternative (mlx-whisper turbo plus alignment) | 82,800 s | ~20-40x RT (assumed; unverified) | ~35-70 min |
| Cut list, ASS captions, b-roll selection (LLM call or rules) | 280 jobs | API/latency bound | ~10-30 min (parallel) |
| Render: trim/concat, crop 9:16, ASS burn, overlays, VideoToolbox encode | ~567k frames output, plus decoding 23 h of source | 150-300 fps aggregate across 3-6 jobs | ~30-90 min |
| **Total (ffmpeg/libass captions)** | | | **~1-3 h** |
| Total if captions rendered with Remotion locally | | Chromium frame capture | likely several hours or more (unmeasured) |

- **The Mac is enough.** Even if every estimate is 2-3x optimistic, one M-series Max finishes within a working day. Overnight batch runs are easy.
- **Pro vs Max chip:** an M4 Pro or base chip roughly doubles the render stage (one encoder, fewer GPU cores).
- **Cloud alternative:** cloud GPUs (L4/A10 with NVENC, or Remotion Lambda) mainly help if animated Remotion-style captions are required, or if runs must finish in under 30 minutes.
- **Remaining risk is quality, not speed.** Bad cuts, mistimed captions and irrelevant b-roll at 280/day mean you need automated QA, e.g. checking cut density, audio pops and caption drift, plus spot-checking.

### Gaps
- No public end-to-end benchmark for a 280-video/day talking-head pipeline on Apple Silicon or cloud GPUs was found.
- Real numbers need a pilot: time 10 representative videos per stage on the target Mac, then extrapolate.
- Source resolution, bitrate and codec (e.g. 4K HEVC from iPhone) strongly affect decode time and were not specified.
