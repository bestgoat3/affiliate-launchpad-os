#!/usr/bin/env node
// Screen-records a scripted walkthrough of the live app with Playwright.
// Usage: BASE_URL=http://localhost:3600 node video/record.cjs <script-id> [--only=sceneA,sceneB] [--vp=desktop|mobile] [--scale=1]
// Output: video/out/<out>/raw.webm + timeline.json (scene start/end seconds, caption, narration).
// Login (platform-tour): DEMO_EMAIL / DEMO_PASSWORD (defaults to the seeded demo partner).
const fs = require('node:fs');
const path = require('node:path');
// Works in the container (playwright + bundled Chromium) or on a Mac (playwright-core + installed Chrome:
// PW_CHANNEL=chrome).
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const { chromium } = pw;
const { cardHtml } = require('./lib/cards.cjs');

const ROOT = __dirname;
const args = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')));
const scriptId = process.argv[2];
if (!scriptId) { console.error('usage: node video/record.cjs <rules-30s|platform-tour> [--only=a,b] [--vp=desktop]'); process.exit(2); }
const script = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', `${scriptId}.json`), 'utf8'));
const BASE = (process.env.BASE_URL || 'http://localhost:3600').replace(/\/$/, '');
const only = args.only ? new Set(args.only.split(',')) : null;
const overlay = fs.readFileSync(path.join(ROOT, 'lib', 'overlay.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

async function appFonts(page) {
  // Borrow the app's real stylesheets and font families so card scenes match the product type exactly.
  // If the app isn't reachable (e.g. a card-only dry run), fall back to system fonts.
  const ok = await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 8000 }).then(() => true).catch(() => false);
  if (!ok) return { styles: [] };
  return page.evaluate(() => {
    const styles = Array.from(document.querySelectorAll('link[rel=stylesheet]')).map((l) => l.href);
    const body = getComputedStyle(document.body).fontFamily;
    const em = document.querySelector('h1 em, .pop, em');
    const serif = em ? getComputedStyle(em).fontFamily : '';
    const monoEl = document.querySelector('.num, code');
    const mono = monoEl ? getComputedStyle(monoEl).fontFamily : '';
    return { styles, sans: body, serif, mono };
  });
}

async function login(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(BASE + '/login');
  await page.fill('[name=email]', process.env.DEMO_EMAIL || 'demo-jordan@demo.invalid');
  await page.fill('[name=password]', process.env.DEMO_PASSWORD || 'demo-password-123');
  await Promise.all([page.waitForURL(/\/app/, { timeout: 30000 }), page.click('button:has-text("Log in")')]);
  const state = await ctx.storageState();
  await ctx.close();
  return state;
}

async function find(page, selectors) {
  for (const s of selectors || []) {
    const loc = page.locator(s).first();
    try { if (await loc.count() && await loc.isVisible()) return loc; } catch { /* bad selector: try next */ }
  }
  return null;
}

let mouse = { x: 200, y: 200 };
async function glide(page, x, y, ms = 650) {
  const from = { ...mouse }; const steps = Math.max(12, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    const t = ease(i / steps);
    await page.mouse.move(from.x + (x - from.x) * t, from.y + (y - from.y) * t);
    await sleep(ms / steps);
  }
  mouse = { x, y };
}
async function glideTo(page, loc) {
  await loc.scrollIntoViewIfNeeded().catch(() => undefined);
  const b = await loc.boundingBox(); if (!b) return false;
  await glide(page, b.x + Math.min(b.width / 2, 120), b.y + b.height / 2);
  return true;
}
async function smoothScroll(page, y) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'smooth' }), y);
  await sleep(900);
}

async function runActions(page, actions = []) {
  for (const a of actions) {
    try {
      if (a.type === 'wait') { await sleep(a.ms || 800); continue; }
      if (a.type === 'scroll') { await smoothScroll(page, a.y || 0); continue; }
      const loc = await find(page, a.selectors);
      if (!loc) { console.log(`   · skip ${a.type}: none of ${JSON.stringify(a.selectors)}`); continue; }
      await glideTo(page, loc);
      if (a.type === 'hover') { await loc.hover({ timeout: 3000 }).catch(() => undefined); await sleep(350); }
      if (a.type === 'click') {
        await page.mouse.down(); await page.mouse.up(); // ripple
        if (!a.noRealClick) await loc.click({ timeout: 4000 }).catch(() => undefined);
        await sleep(500);
      }
      if (a.type === 'type') {
        await loc.click({ timeout: 3000 }).catch(() => undefined);
        await loc.fill('').catch(() => undefined);
        await loc.pressSequentially(a.text || '', { delay: 85 }).catch(() => undefined);
      }
    } catch (e) { console.log(`   · action ${a.type} failed: ${e.message.split('\n')[0]}`); }
  }
}

(async () => {
  const vps = script.viewports.filter((v) => !args.vp || v.name === args.vp);
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const state = script.login ? await login(browser) : undefined;
  for (const vp of vps) {
    const outDir = path.join(ROOT, 'out', vp.out);
    fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true });
    const scale = Number(args.scale || 1);
    const size = { width: vp.width, height: vp.height };
    const fontsCtx = await browser.newContext({ viewport: size });
    const fonts = await appFonts(await fontsCtx.newPage()); await fontsCtx.close();
    const ctx = await browser.newContext({
      viewport: size, deviceScaleFactor: scale, storageState: state, reducedMotion: 'no-preference',
      recordVideo: { dir: outDir, size: { width: size.width * scale, height: size.height * scale } },
    });
    await ctx.addInitScript(overlay);
    const page = await ctx.newPage();
    const t0 = Date.now();
    const timeline = [];
    const scenes = script.scenes.filter((s) => !only || only.has(s.id));
    const rules = script.scenes.filter((s) => s.type === 'rule');
    console.log(`▶ ${vp.out}: ${scenes.length} scenes @ ${size.width}x${size.height}`);
    for (const s of scenes) {
      const start = (Date.now() - t0) / 1000;
      console.log(` • ${s.id}`);
      if (s.type === 'page') {
        let resp = await page.goto(BASE + s.route, { waitUntil: 'domcontentloaded' }).catch(() => null);
        if ((!resp || resp.status() >= 400 || !page.url().includes(s.route)) && s.fallbackRoute) {
          resp = await page.goto(BASE + s.fallbackRoute, { waitUntil: 'domcontentloaded' }).catch(() => null);
        }
        await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => undefined);
        await sleep(500);
      } else {
        await page.setContent(cardHtml(s, fonts, rules.indexOf(s) + 1, rules.length), { waitUntil: 'load' });
        await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => undefined);
        // setContent documents don't run init scripts: mount the cursor/caption overlay explicitly.
        await page.addScriptTag({ content: overlay }).catch(() => undefined);
      }
      await page.evaluate((c) => window.__nv && window.__nv.caption(c), s.caption || '').catch(() => undefined);
      if (s.type === 'page') { await glide(page, size.width * 0.55, size.height * 0.4, 500); await runActions(page, s.actions); }
      const elapsed = (Date.now() - t0) / 1000 - start;
      const minDur = Number(s.minDuration || 3);
      if (elapsed < minDur) await sleep((minDur - elapsed) * 1000);
      await page.evaluate(() => window.__nv && window.__nv.hideCaption()).catch(() => undefined);
      await sleep(250);
      timeline.push({ id: s.id, start, end: (Date.now() - t0) / 1000, caption: s.caption || '', narration: s.narration || '' });
    }
    const video = page.video();
    await ctx.close();
    const src = await video.path();
    fs.renameSync(src, path.join(outDir, 'raw.webm'));
    fs.writeFileSync(path.join(outDir, 'timeline.json'), JSON.stringify({ script: scriptId, out: vp.out, width: size.width * scale, height: size.height * scale, scenes: timeline }, null, 2));
    console.log(`✓ ${outDir}/raw.webm (${timeline.length} scenes, ${timeline.at(-1)?.end.toFixed(1)}s)`);
  }
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
