# CLAUDE CODE EDITOR PROMPT: High-Retention YouTube Edit

> **How to use:** When the raw footage is recorded, open Claude Code in this repo, drop the footage into `content/youtube/ai-affiliate-45k/raw/`, and paste everything below the line as your prompt. Claude Code reads `01-SCRIPT.md` and follows this guide end to end.

---

You are the lead editor for a YouTube video for **Affiliate Launchpad** (creator: Karl). Your job is a **7:00–7:45, high-retention, zero-dead-air edit** that funnels viewers to a free live class on Wednesday (link in bio/description).

## 0. INPUTS
- Script: `content/youtube/ai-affiliate-45k/01-SCRIPT.md` (follow every `[ON SCREEN]`, `[GFX]`, `[SFX]` cue)
- Raw footage: `content/youtube/ai-affiliate-45k/raw/` (A-roll talking head + screen recordings + dashboard captures + post screenshots)
- Brand reference: `landing-page/index.html` (CSS variables), `landing-page/logo-dark.svg`, `landing-page/favicon.svg`
- Tools available: `ffmpeg`, `ffprobe`, Node + Playwright (Chromium preinstalled), Python 3. Install `auto-editor` and `openai-whisper` (or `faster-whisper`) with pip if needed.
- Output folder: `content/youtube/ai-affiliate-45k/exports/` (do not commit video files; add to `.gitignore`)

## 1. BRAND SYSTEM (use exactly, nothing off-brand)
| Token | Hex | Use |
|---|---|---|
| Black | `#0A0A0A` | Backgrounds, card fills, caption stroke |
| Charcoal | `#1A1A1A` / `#242424` | Card layers, depth |
| Gold | `#C9A84C` | Primary accent, keywords, arrows, borders |
| Gold Light | `#E5C46A` | Highlights, gradients (`135deg #C9A84C → #E5C46A`) |
| Gold Dim | `#8B6F2E` | Shadows, 3D extrusion side faces |
| Off-White | `#F5F5F0` | Main text |
| Money Green | `#34D399` | Earnings numbers, "+" values only |
| Alert Red | `#EF4444` | "The hard way", strike-throughs only |

- **Headline font:** Playfair Display 900 (italic for emotional words like *real*, *free*)
- **UI, caption and number font:** Inter 800 / ExtraBold (tabular numbers for counters)
- **Logo:** gold rocket from `favicon.svg`. Watermark bottom-right at 60% opacity, 64px, throughout.
- **Look:** dark luxury. Black + gold, subtle film grain (3%), soft gold glow (`box-shadow 0 8px 32px rgba(201,168,76,.5)`), rounded 12px corners. No other colors, no stock-template look.

## 2. PASS 1: SYNC + TRANSCRIBE
1. Sync camera audio to the mic using the on-camera clap. Use the external mic audio.
2. Transcribe all A-roll with word-level timestamps (Whisper `medium` or better). Save to `exports/transcript.json`.
3. Match the transcript to `01-SCRIPT.md`. For each line, **pick the best take** (clearest delivery, most energy, no stumbles). If two takes tie, use the later one. Log choices in `exports/take-log.md`.

## 3. PASS 2: ZERO-GAP CUTTING (most important rule)
The video must have **no noticeable gaps, pauses, breaths or dead frames.** It should feel like one continuous high-energy delivery.
- Remove all silence longer than **0.15s** (threshold about **-38 dB**; adjust to the noise floor measured with `ffmpeg -af astats`). Keep **0.04s padding** before each word and **0.06s** after, so consonants never get clipped.
- Cut out: breaths, "um/uh/like/so" fillers, false starts, repeated words, lip smacks, and the 2-second pauses between sections.
- **Never cut mid-word.** Snap cuts to zero-crossings and add a **10ms audio crossfade** on every cut to kill clicks/pops.
- Use **J-cuts and L-cuts** (audio leads the picture by 4–8 frames) on every transition between A-roll and B-roll, so the voice is never interrupted.
- Every jump cut in A-roll alternates framing so it never looks like a glitch: **100% → 112% punch-in → 100% → 106%**, re-centered on the face (eyes on the upper third line).
- **QA gate:** run `ffmpeg -i final.mp4 -af silencedetect=noise=-40dB:d=0.25 -f null -` on the final export. The **only** allowed silences are inside the end screen. Any other hit means you fix it and re-export.
- Run `ffmpeg -i final.mp4 -vf blackdetect=d=0.04 -f null -` too. There must be **zero** black frames before the end screen.

## 4. PASS 3: RETENTION STRUCTURE
- **Visual change every 2–4 seconds**, always: a cut, zoom, B-roll, graphic, caption emphasis, or screen move. Never more than 4s of static frame.
- **First 3 seconds:** open on the dashboard number (no logo, no intro, no title card). Voice starts on frame 1.
- **First 30 seconds:** faster cutting (a change every 1.5–2.5s). This is where most viewers leave.
- **Open loops:** at 0:20 ("the exact prompt") add a small gold "🔒 PROMPT COMING UP" tag top-right for 2s. When the prompt appears in Step 2, play an unlock SFX and show the tag "🔓 UNLOCKED."
- **Progress bar:** a thin 4px gold progress bar at the very bottom, with chapter tick marks (subtle, 70% opacity).
- **Section 7 (the bridge):** cut pace slows to a change every 4–5s, the music drops to a soft pad, and the frame tightens. The contrast makes the class pitch feel personal and important. **Still zero gaps.**
- **Pattern interrupts** (use each 2–4 times, spread out): a 3-frame white flash on big numbers, a whip-pan between sections, a quick "record scratch" freeze-frame with a 1-word caption ("WAIT."), and a camera-shake impact (8px, 6 frames) on the formula.

## 5. PASS 4: CAPTIONS (burned in)
- Font: **Inter ExtraBold**, 64px at 1080p, off-white `#F5F5F0`, 6px black `#0A0A0A` stroke, slight drop shadow.
- **2–4 words per line**, one line at a time, centered at lower-middle (above the progress bar, never covering the face or the screen-recording focus area).
- **Keyword highlight:** money numbers in green `#34D399`; key terms (*AI*, *Claude AI*, *Facebook*, *text post*, *high-paying offer*, *affiliate*, *Wednesday*, *free class*) in gold `#C9A84C` with a 1.08x scale pop.
- Word-by-word reveal synced to the audio (from the Whisper word timestamps).
- Spell correctly: **Claude AI**, **Affiliate Launchpad**, **Facebook**. Numbers as **$45,000**, **$10K/month**.
- Also export a clean `.srt` (no styling) for YouTube upload: `exports/captions.srt`.

## 6. PASS 5: MOTION GRAPHICS (build as HTML/CSS, render with Playwright)
Build each graphic as an HTML file in `content/youtube/ai-affiliate-45k/graphics/` using the brand tokens. Render it with Playwright by stepping animation time frame-by-frame (`document.getAnimations().forEach(a => a.currentTime = t)`), screenshot with a transparent background, and encode to **ProRes 4444 with alpha** (`-c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le`) at the project frame rate. Required graphics:

| # | Graphic | Where | Spec |
|---|---|---|---|
| G1 | **Dashboard 3D reveal** | 0:00 | Screen capture of the $45K dashboard on a 3D card (perspective 1200px, rotateX 12° → 0°, rotateY -10° → 0°) over 0.8s, gold glow, the number counts up from $0 in 1.2s (tabular figures, green) |
| G2 | **Keyword pop** (reusable) | throughout | One word or phrase, Playfair 900, gold gradient, scale 0.6 → 1.1 → 1.0 with overshoot (0.35s), then out over 0.2s |
| G3 | **Lower third** | 0:27 | Rocket icon + "KARL" (Inter 800, off-white) + "Founder, Affiliate Launchpad" (gold), slides in from the left on a black glass panel with a gold left border, 4s on screen |
| G4 | **Affiliate diagram** | Section 3 | YOU → LINK → SALE → 💰 nodes, connecting gold lines draw on, each node pops in sequence |
| G5 | **Math split-screen** | Section 4 | Left "THE HARD WAY" `$2 × 5,000` (red tint, strike-through draws across); right "MY WAY" `$100 × 100 = $10K` (gold, slams in with shake) |
| G6 | **3D formula** | Section 5 | Three extruded 3D tiles (gold front face, gold-dim side faces): AI ➕ TEXT POST ➕ HIGH-PAYING OFFER 🟰 $$$. Each tile drops in with an impact; slow 3D orbit (±8°) while on screen |
| G7 | **Step cards** ×3 | Section 6 | "STEP 1 · THE OFFER" / "STEP 2 · THE AI" / "STEP 3 · THE CONVERSATION". Full-frame 0.8s card, big gold numeral, then it shrinks to a top-left corner tag for the rest of the step |
| G8 | **Prompt card** | Step 2 | Full-screen black card with the Claude prompt in Inter 500, gold border, "📸 SCREENSHOT THIS" tag. **Hold at least 3.5s** |
| G9 | **Funnel** | Step 3 | POST → COMMENT → DM → LINK → 💰 flowing top to bottom, each stage lights up gold on the beat |
| G10 | **Highlight ring + arrow** (reusable) | screen recordings | Hand-drawn style gold circle/underline that draws on in 0.3s, pointing at the commission rate, comment counts, earnings |
| G11 | **Class CTA card** | Section 7–8 | "FREE LIVE CLASS · THIS WEDNESDAY · 🔗 LINK IN BIO", gold gradient button that pulses (1.0 → 1.04), bouncing arrow pointing down |
| G12 | **Disclaimer strip** | 0:02–0:04 | Small Inter 500 text, 60% opacity, bottom of frame: "Personal results, not typical. Not a guarantee of income." |
| G13 | **End screen** | last 20s | Black background, logo, slots for YouTube's subscribe element + 1 video + 1 playlist, "See you Wednesday 🚀" in Playfair italic |

**Screen recordings:**
- Zoom into the active area at all times (Ken Burns, 1.3x–1.8x), following the cursor. Never show a full desktop at 100% for more than 1s.
- Add a soft gold cursor highlight ring.
- **Blur all personal info:** names, profile photos, emails, account IDs, and customer names in the dashboard. Gaussian blur at 30 or stronger, tracked to motion.
- Speed up Claude's response generation 2–3x, but slow back to 1x the moment the finished output is visible.

**Color grade (A-roll):** slightly warm (+6 temp), lifted blacks to `#0A0A0A` tone, +10 contrast, gentle highlight rolloff, skin tones protected. Add a subtle gold-tinted vignette (15%).

## 7. PASS 6: SOUND DESIGN
**Music:**
- Royalty-free / licensed only (YouTube Audio Library, Epidemic, Artlist). Keep the license text in `exports/licenses.md`.
- Energetic modern hip-hop or trap instrumental, 90–100 BPM, for Sections 1–6. Switch on a hard cut to a soft ambient pad for Section 7. Bring a confident uplifting beat back for Section 8 and the end screen.
- Change or evolve the music at each section boundary so the ear gets a new "chapter" signal.

**Levels:**
- Voice: **-14 LUFS integrated** for the final mix, true peak **-1.0 dBTP**.
- Music ducked to about **-26 LUFS** under voice (sidechain, 150ms release). Music swells to -18 LUFS only between lines and on graphics.
- Voice chain: high-pass 80Hz → de-ess → light compression (3:1) → presence boost +2dB at 4kHz → limiter.

**SFX map** (keep SFX subtle, -20 to -24 dB, never masking a word):

| Moment | SFX |
|---|---|
| Dashboard number lands (0:00) | Cash register / "cha-ching" |
| Every section transition | Whoosh (short, 0.3s) |
| Keyword pops | Soft pop / click |
| Math slam, formula tiles | Deep impact / boom + riser before |
| Strike-through on "hard way" | Marker swipe / error buzz (quiet) |
| Highlight rings | Pencil scribble / soft ding |
| Typing the prompt | Keyboard clacks |
| Prompt revealed | Unlock / "level up" chime |
| Funnel stages | Ascending ticks, then a coin sound at 💰 |
| Bridge proof flashes | Camera shutter |
| CTA card | Notification ding |
| Freeze-frame "WAIT." | Record scratch |

## 8. CHAPTERS (lock timestamps after the edit, then update `03-SEO-PACKAGE.md`)
Use the real final timecodes. The first chapter must be `0:00`, and you need at least 3 chapters, each at least 10s long.

## 9. EXPORT
- **Master:** 3840×2160 if the source is 4K, otherwise 1920×1080. 30fps (or match the source frame rate; don't mix). H.264 High, CRF 16 / about 40 Mbps, AAC 320kbps 48kHz, `-movflags +faststart`. File: `exports/AI-Affiliate-45K-FINAL.mp4`.
- Also export `exports/captions.srt` and `exports/chapters.txt`.

## 10. FINAL QA CHECKLIST (all must pass before you report done)
- [ ] Runtime is 6:30–8:00
- [ ] `silencedetect` shows no silence ≥0.25s before the end screen
- [ ] `blackdetect` shows no black frames before the end screen
- [ ] No cut mid-word, no clicks or pops (listen with headphones at every cut, or check the waveform for discontinuities)
- [ ] Voice starts on frame 1, and the dashboard number is visible by 0:01
- [ ] Visual change at least every 4s (log the longest static stretch)
- [ ] Prompt card is on screen for at least 3.5s and readable at 720p
- [ ] All personal or customer info is blurred
- [ ] The disclaimer appears in the first 5 seconds
- [ ] Only brand colors and fonts are used (Playfair Display, Inter, the hex values above)
- [ ] "Claude AI" is mentioned and captioned correctly
- [ ] The class CTA appears at least 3 times: soft tease (0:20 "stay to the end"), main pitch (Section 7), final CTA (Section 8)
- [ ] Loudness is -14 LUFS ±1, true peak ≤ -1 dBTP (`ffmpeg -af loudnorm=print_format=summary`)
- [ ] Write `exports/qa-report.md` with the measured values for every item

## 11. AFTER THE VIDEO IS DONE: THUMBNAIL PROMPT
Run this only after the final edit is approved:

> Create 3 YouTube thumbnails (1280×720, PNG, under 2MB) for this video using the Affiliate Launchpad brand (black `#0A0A0A`, gold `#C9A84C`/`#E5C46A`, money green `#34D399`, Playfair Display 900 + Inter 800). Pull the best expressive frame of Karl from the A-roll: shocked, confident, or pointing (eyes open, mouth slightly open, face lit). Cut him out cleanly, put him on the right 40% of the frame, and add a thin gold rim light.
> - **A, "Proof":** blurred-edge 3D-tilted crop of the real dashboard showing **$45,312** (the actual number) in green, plus text "**TEXT POSTS?!**" in Playfair 900 off-white with a gold underline. Small Claude AI logo top-left.
> - **B, "Formula":** three gold 3D tiles "**AI + POST = $45K**", with Karl pointing at them.
> - **C, "Curiosity":** a Facebook-style text post card with the text blurred except for the first line "I didn't post a single video…" and a big green "**$45K/mo**" stamp, plus Karl's reaction face.
>
> Rules: max 4 words of text, readable at 160px wide (test by downscaling), high contrast, no clutter, no red arrows/emojis overload, and the face takes at least 25% of the frame. Export `thumb-A.png`, `thumb-B.png`, `thumb-C.png` and a side-by-side preview at mobile size. Recommend one to start, and test the others with YouTube "Test & Compare."
