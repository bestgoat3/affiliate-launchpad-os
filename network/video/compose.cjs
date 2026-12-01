#!/usr/bin/env node
// Turns video/out/<out>/raw.webm + timeline.json (+ optional voice/<scene>.wav) into final MP4s.
// Each scene is stretched (last frame held) to fit its narration, then everything is concatenated,
// mixed with a generated soft pad (royalty-free, made here with ffmpeg) and loudness-normalised.
// Usage: node video/compose.cjs <out-name> [--heights=1080,720] [--publish] [--burn]
//   --publish  copy results to public/media/<out>.mp4 / -720.mp4 / .vtt / .jpg (VideoSlot reads these)
//   --burn     burn captions into the picture (sidecar .vtt is always written)
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = __dirname;
const out = process.argv[2];
if (!out) { console.error('usage: node video/compose.cjs <out-name> [--heights=1080,720] [--publish] [--burn]'); process.exit(2); }
const flags = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const dir = path.join(ROOT, 'out', out);
const tl = JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json'), 'utf8'));
const raw = path.join(dir, 'raw.webm');
const heights = String(flags.heights || (tl.height > tl.width ? '1920,1280' : '1080,720')).split(',').map(Number);
const work = path.join(dir, 'work'); fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true });

const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
const probeDur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const even = (n) => Math.round(n / 2) * 2;
const H = Math.max(...heights);
const W = even((tl.width / tl.height) * H);

// 1) One normalised segment per scene, padded to its narration length.
const parts = []; let cursor = 0; const cues = [];
for (const [i, s] of tl.scenes.entries()) {
  const segLen = Math.max(0.5, s.end - s.start);
  const voice = path.join(dir, 'voice', `${s.id}.wav`);
  const vDur = fs.existsSync(voice) ? probeDur(voice) : 0;
  const T = Math.max(segLen, vDur ? vDur + 0.6 : 0);
  const seg = path.join(work, `${String(i).padStart(2, '0')}-${s.id}.mp4`);
  const vf = `fps=30,scale=${W}:${H}:flags=lanczos,setsar=1,tpad=stop_mode=clone:stop_duration=${(T - segLen + 0.05).toFixed(3)},trim=duration=${T.toFixed(3)},setpts=PTS-STARTPTS`;
  const audioIn = vDur ? ['-i', voice] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono'];
  const af = vDur ? `adelay=250|250,apad,atrim=duration=${T.toFixed(3)},asetpts=PTS-STARTPTS` : `atrim=duration=${T.toFixed(3)}`;
  ff(['-ss', s.start.toFixed(3), '-t', segLen.toFixed(3), '-i', raw, ...audioIn,
    '-filter_complex', `[0:v]${vf}[v];[1:a]${af},aformat=sample_rates=48000:channel_layouts=mono[a]`,
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', seg]);
  parts.push(seg);
  if (s.caption) cues.push({ from: cursor + 0.2, to: cursor + T - 0.15, text: s.caption });
  cursor += T;
}
const total = cursor;

// 2) Concatenate.
const list = path.join(work, 'list.txt');
fs.writeFileSync(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
const joined = path.join(work, 'joined.mp4');
ff(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined]);

// 3) Soft generated pad (A-major-ish chord, slow swells), quietly under the voice.
const bed = path.join(work, 'bed.wav');
const chord = [[110, 0.05, 0.05], [220, 0.045, 0.07], [277.18, 0.035, 0.09], [329.63, 0.035, 0.11], [440, 0.018, 0.13]]
  .map(([f, a, m], k) => `${a}*sin(2*PI*${f}*t)*(0.65+0.35*sin(2*PI*${m}*t+${k}))`).join('+');
ff(['-f', 'lavfi', '-i', `aevalsrc=${chord}:s=48000:d=${(total + 1).toFixed(2)}`,
  '-af', `lowpass=f=1400,aecho=0.8:0.7:60|120:0.25|0.18,afade=t=in:d=2,afade=t=out:st=${Math.max(0, total - 2.5).toFixed(2)}:d=2.5,loudnorm=I=-30:TP=-6:LRA=7,atrim=duration=${total.toFixed(3)}`,
  '-ar', '48000', '-ac', '2', bed]);

// 4) Captions (always as sidecar VTT).
const ts = (t) => { const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`; };
const vtt = 'WEBVTT\n\n' + cues.map((c, i) => `${i + 1}\n${ts(c.from)} --> ${ts(c.to)}\n${c.text}\n`).join('\n');
fs.writeFileSync(path.join(dir, `${out}.vtt`), vtt);

// 5) Final mixes at each height; voice ducked bed, -16 LUFS overall (web/mobile standard).
const outputs = [];
for (const h of heights) {
  const w = even((tl.width / tl.height) * h);
  const dst = path.join(dir, h === H ? `${out}.mp4` : `${out}-${h}.mp4`);
  const burn = flags.burn ? `,subtitles=${path.join(dir, `${out}.vtt`).replace(/:/g, '\\:')}:force_style='FontName=Helvetica,FontSize=18,PrimaryColour=&H00F2F5F7,BackColour=&H661A0B0E,BorderStyle=4,Outline=0,MarginV=36'` : '';
  ff(['-i', joined, '-i', bed, '-filter_complex',
    `[0:v]scale=${w}:${h}:flags=lanczos${burn}[v];[0:a]aformat=channel_layouts=stereo,volume=1.0[vo];[1:a]volume=1.0[bg];[vo][bg]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[a]`,
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', h >= 1080 ? '20' : '23', '-pix_fmt', 'yuv420p',
    '-profile:v', 'high', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '160k', dst]);
  outputs.push(dst);
}
const poster = path.join(dir, `${out}.jpg`);
ff(['-ss', Math.min(3, total / 3).toFixed(2), '-i', outputs[0], '-frames:v', '1', '-q:v', '3', poster]);

if (flags.publish) {
  const media = path.join(ROOT, '..', 'public', 'media'); fs.mkdirSync(media, { recursive: true });
  for (const f of [...outputs, path.join(dir, `${out}.vtt`), poster]) fs.copyFileSync(f, path.join(media, path.basename(f)));
  console.log(`published → public/media/${out}.{mp4,vtt,jpg} (+ ${heights.filter((h) => h !== H).map((h) => `${out}-${h}.mp4`).join(', ')})`);
}
// Optional: push finished files to the app (e.g. an admin media endpoint) so nothing has to be copied by hand.
//   MEDIA_UPLOAD_URL=https://noblevant.com/api/admin/media MEDIA_UPLOAD_TOKEN=… → PUT <url>/<filename>
if (process.env.MEDIA_UPLOAD_URL) {
  for (const f of [...outputs, path.join(dir, `${out}.vtt`), poster]) {
    execFileSync('curl', ['-sS', '--fail', '-X', 'PUT', '-H', `Authorization: Bearer ${process.env.MEDIA_UPLOAD_TOKEN || ''}`,
      '-H', `Content-Type: ${f.endsWith('.mp4') ? 'video/mp4' : f.endsWith('.vtt') ? 'text/vtt' : 'image/jpeg'}`,
      '--data-binary', `@${f}`, `${process.env.MEDIA_UPLOAD_URL.replace(/\/$/, '')}/${path.basename(f)}`], { stdio: 'inherit' });
    console.log(`uploaded ${path.basename(f)}`);
  }
}
console.log(`✓ ${out}: ${total.toFixed(1)}s, ${W}x${H}; ${outputs.map((o) => path.basename(o)).join(', ')}`);
