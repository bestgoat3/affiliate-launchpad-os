// Renders a post JSON into 1080x1920 slide PNGs (carousel / photo mode / pins) and a silent-audio MP4 (Reel / Short).
// Usage: node autopilot/render.mjs <post.json> [...]   Output: autopilot/out/<id>/
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
// require() resolves the globally pre-installed Playwright in cloud sessions; ESM import does not.
const { chromium } = createRequire(import.meta.url)('playwright');
import { lintPost } from './lint.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const esc = (s = '') => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

const THEMES = {
  ink: { bg: '#0b0d12', fg: '#f5f6f8', dim: '#9aa3b2', accent: '#3ddc97' },
  paper: { bg: '#f6f3ec', fg: '#14161a', dim: '#5c6370', accent: '#e4572e' },
  cobalt: { bg: '#0f2a6b', fg: '#ffffff', dim: '#b9c6ea', accent: '#ffd166' },
};

function slideHtml(post, slide, i, n) {
  const t = THEMES[post.theme] ?? THEMES.ink;
  const isHook = i === 0;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}
    body{width:1080px;height:1920px;background:${t.bg};color:${t.fg};
      font-family:Inter,"Helvetica Neue","Liberation Sans","DejaVu Sans",sans-serif;
      display:flex;flex-direction:column;justify-content:center;padding:150px 96px 330px}
    .n{position:absolute;top:150px;left:96px;font-size:36px;font-weight:700;letter-spacing:.12em;color:${t.accent}}
    h1{font-size:${isHook ? 112 : 88}px;line-height:1.06;font-weight:800;letter-spacing:-.02em;text-wrap:balance}
    p{margin-top:48px;font-size:54px;line-height:1.3;color:${t.dim};text-wrap:pretty}
    .bar{width:120px;height:12px;background:${t.accent};margin-bottom:56px;border-radius:6px}
    .foot{position:absolute;bottom:330px;left:96px;right:96px;font-size:34px;color:${t.dim}}
  </style></head><body>
    <div class="n">${isHook ? '' : `${i} / ${n - 1}`}</div>
    <div class="bar"></div>
    <h1>${esc(slide.title)}</h1>
    ${slide.body ? `<p>${esc(slide.body)}</p>` : ''}
    ${slide.foot ? `<div class="foot">${esc(slide.foot)}</div>` : ''}
  </body></html>`;
}

async function render(file, browser) {
  const post = JSON.parse(readFileSync(file, 'utf8'));
  const problems = lintPost(post);
  if (problems.length) throw new Error(`${post.id ?? file} failed compliance lint:\n  - ${problems.join('\n  - ')}`);

  const out = join(here, 'out', post.id);
  mkdirSync(out, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  const pngs = [];
  for (let i = 0; i < post.slides.length; i++) {
    await page.setContent(slideHtml(post, post.slides[i], i, post.slides.length));
    const png = join(out, `slide-${String(i + 1).padStart(2, '0')}.png`);
    await page.screenshot({ path: png });
    pngs.push(png);
  }
  await page.close();

  // Reading time: ~0.28s per word, clamped; the hook stays short so the first swipe decision lands on slide 2.
  const secs = post.slides.map((s, i) => {
    const words = `${s.title} ${s.body ?? ''}`.split(/\s+/).length;
    return i === 0 ? 2.2 : Math.min(4.5, Math.max(2.4, words * 0.28));
  });
  const args = ['-y', '-loglevel', 'error'];
  pngs.forEach((p, i) => args.push('-loop', '1', '-t', String(secs[i]), '-i', p));
  args.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo');
  const n = pngs.length;
  args.push(
    '-filter_complex', `${pngs.map((_, i) => `[${i}:v]`).join('')}concat=n=${n}:v=1:a=0,fps=30,format=yuv420p[v]`,
    '-map', '[v]', '-map', `${n}:a`, '-shortest',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'aac', '-movflags', '+faststart',
    join(out, 'video.mp4'),
  );
  execFileSync('ffmpeg', args);

  writeFileSync(join(out, 'caption.txt'), post.caption + '\n');
  writeFileSync(join(out, 'dm.txt'), post.dm_text + '\n');
  console.log(`rendered ${post.id}: ${n} slides, ${secs.reduce((a, b) => a + b, 0).toFixed(1)}s`);
}

const browser = await chromium.launch();
let failed = 0;
for (const f of process.argv.slice(2)) {
  try { await render(f, browser); } catch (e) { failed++; console.error(e.message); }
}
await browser.close();
process.exit(failed ? 1 : 0);
