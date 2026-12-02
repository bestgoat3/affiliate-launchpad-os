// Visual-quality and speed regression guard. Visits every public page, a creator page and a creator offer page,
// every /app tab (demo partner) and every admin nav page (owner, 2FA), on iPhone emulation and on desktop, and
// FAILS (exit 1) on:
//   - any page error (includes React hydration errors #418/#423/#425)
//   - any console error, except network-blocked external resources (net::ERR_* for non-localhost hosts)
//   - any same-origin resource answering 4xx/5xx
//   - CLS > 0.05 (load, settle, then scroll to the bottom and back: shifts while scrolling count, as for a visitor)
//   - horizontal scroll at 390 px (iPhone)
//   - landing page LCP over budget on a throttled iPhone (4x CPU, "Fast 4G"); E2E_LCP_BUDGET ms, default 2500
//   - a hydration race: admin pages loaded on a very slow phone connection must not hit React #418 (E2E_SLOW=0 skips)
// Usage: BASE_URL=http://localhost:3100 node e2e/quality.cjs   (npm run e2e:quality)
// Owner login: the owner's TOTP key from E2E_TOTP_SECRET, or the key e2e/flow.cjs saved for this server, or it
// enrolls 2FA itself on a fresh database (and saves the key). Demo data is reseeded when the demo partner is missing.
const { chromium } = require('playwright');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const B = (process.env.BASE_URL ?? 'http://localhost:3100').replace(/\/$/, '');
const HOST = new URL(B).host;
const LCP_BUDGET = Number(process.env.E2E_LCP_BUDGET ?? 2500);
const CLS_BUDGET = 0.05;
const OWNER = { email: process.env.OWNER_EMAIL ?? 'owner@example.com', password: process.env.OWNER_PASSWORD ?? 'ownerpass123' };
const PARTNER = { email: 'demo-jordan@demo.invalid', password: 'demo-password-123' };
const TOTP_FILE = path.join(os.tmpdir(), `noblevant-e2e-totp-${HOST.replace(/[^\w.-]/g, '_')}.txt`);
const IPHONE = {
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, timezoneId: 'America/New_York', locale: 'en-US',
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
};
const DESKTOP = { viewport: { width: 1440, height: 900 }, timezoneId: 'America/Chicago', locale: 'en-US' };

const PUBLIC = ['/', '/apply', '/login', '/login/forgot', '/legal', '/legal/terms', '/legal/privacy', '/legal/partner-terms', '/how-it-works',
  '/guides/finance-affiliate-programs', '/guides/business-affiliate-programs', '/guides/high-paying-affiliate-programs'];
const APP = ['/app', '/app/offers', '/app/links', '/app/stats', '/app/payouts'];
const ADMIN = ['/admin', '/admin?view=demo', '/admin/applications', '/admin/applications?tab=table', '/admin/applications?tab=invites', '/admin/partners',
  '/admin/partners?view=demo', '/admin/insights', '/admin/offers', '/admin/requests', '/admin/comparison', '/admin/broadcast', '/admin/payouts',
  '/admin/sync', '/admin/backup', '/admin/emails', '/admin/emails?tab=templates', '/admin/settings', '/admin/audit'];

function totp(secret) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, val = 0; const out = [];
  for (const c of secret) { val = (val << 5) | A.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(); const o = h[h.length - 1] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000).padStart(6, '0');
}
const sameOrigin = (u) => { try { return new URL(u).host === HOST; } catch { return false; } };

const failures = [];
const rows = [];
const fail = (label, url, what) => failures.push(`[${label}] ${url.replace(B, '')} :: ${what}`);

async function newPage(browser, label, device, storageState) {
  const ctx = await browser.newContext({ ...device, ...(storageState ? { storageState } : {}) });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => fail(label, page.url(), `PAGEERROR ${e.message.slice(0, 300)}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    const loc = m.location()?.url ?? '';
    // Network-blocked third-party resources (e.g. a sandbox without internet): not our bug.
    if (/net::ERR_|Failed to load resource/.test(t) && loc && !sameOrigin(loc)) return;
    if (/net::ERR_(TUNNEL|PROXY|NAME|CONNECTION|INTERNET|ADDRESS)/.test(t) && !t.includes(HOST)) return;
    fail(label, page.url(), `console.error ${t.slice(0, 300)}`);
  });
  page.on('response', (r) => { if (r.status() >= 400 && sameOrigin(r.url())) fail(label, page.url(), `${r.status()} ${r.url().replace(B, '')}`); });
  await page.addInitScript(() => {
    const m = (window.__q = { cls: 0, lcp: 0, shifts: [] });
    try {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { m.cls += e.value; m.shifts.push(`${Math.round(e.startTime)}ms ${e.value.toFixed(3)} ${(e.sources || []).map((s) => s.node ? s.node.nodeName + '.' + String(s.node.className || '').slice(0, 40) : '?').join(' | ')}`); } }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) m.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {}
  });
  return { ctx, page };
}

async function check(label, page, url, { lcpBudget } = {}) {
  let status = 0;
  try { status = (await page.goto(B + url, { waitUntil: 'load', timeout: 60000 }))?.status() ?? 0; }
  catch (e) { fail(label, B + url, `navigation ${e.message.slice(0, 120)}`); return; }
  if (status >= 400) fail(label, B + url, `HTTP ${status}`);
  await page.waitForTimeout(1500); // hydration, effects, first animations
  const lcp = await page.evaluate(() => Math.round(window.__q.lcp));
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 100)); }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    return { ttfb: Math.round(n?.responseStart ?? 0), fcp: Math.round(fcp?.startTime ?? 0), cls: window.__q.cls, shifts: window.__q.shifts.slice(0, 4),
      hscroll: document.documentElement.scrollWidth > window.innerWidth + 1, width: document.documentElement.scrollWidth };
  });
  rows.push({ device: label, url, status, ttfb: m.ttfb, fcp: m.fcp, lcp, cls: +m.cls.toFixed(4) });
  if (m.cls > CLS_BUDGET) fail(label, B + url, `CLS ${m.cls.toFixed(3)} > ${CLS_BUDGET}: ${m.shifts.join(' ; ')}`);
  if (label.startsWith('iphone') && m.hscroll) fail(label, B + url, `horizontal scroll at 390px (page is ${m.width}px wide)`);
  if (lcpBudget && lcp > lcpBudget) fail(label, B + url, `LCP ${lcp}ms > ${lcpBudget}ms`);
}

async function throttle(page, { cpu = 4, latency = 60, down = 9e6 / 8 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: down, uploadThroughput: 1.5e6 / 8 });
  return cdp;
}

async function ownerState(browser) {
  const { ctx, page } = await newPage(browser, 'login', DESKTOP);
  await page.goto(B + '/login'); await page.fill('[name=email]', OWNER.email); await page.fill('[name=password]', OWNER.password);
  await page.click('button:has-text("Log in")'); await page.waitForURL(/\/login\/2fa|\/admin/);
  if (page.url().includes('/login/2fa')) {
    let key = process.env.E2E_TOTP_SECRET;
    const enroll = page.locator('text=/Key: [A-Z2-7]+/');
    if (await enroll.count()) { key = (await enroll.innerText()).split('Key: ')[1].trim(); fs.writeFileSync(TOTP_FILE, key); }
    if (!key && fs.existsSync(TOTP_FILE)) key = fs.readFileSync(TOTP_FILE, 'utf8').trim();
    if (!key) throw new Error(`owner has 2FA but no key: set E2E_TOTP_SECRET or run e2e/flow.cjs first (it saves ${TOTP_FILE})`);
    await page.fill('[name=code]', totp(key)); await page.click('button:has-text("Verify")'); await page.waitForURL(/\/admin/);
  }
  const state = await ctx.storageState();
  // Demo data (demo partner + creator page) is needed below.
  await page.goto(B + '/admin/partners?view=demo');
  if (!(await page.locator('text=Jordan Rivers').count())) {
    await page.goto(B + '/admin?view=demo'); await page.click('button:has-text("Reseed demo")'); await page.waitForTimeout(6000);
  }
  await ctx.close();
  return state;
}

async function partnerState(browser) {
  const { ctx, page } = await newPage(browser, 'login', DESKTOP);
  await page.goto(B + '/login'); await page.fill('[name=email]', PARTNER.email); await page.fill('[name=password]', PARTNER.password);
  await page.click('button:has-text("Log in")'); await page.waitForURL(/\/app/);
  const state = await ctx.storageState();
  // The demo creator's public page and one offer page.
  const p = await page.goto(B + '/c/demo-jordan');
  const offer = p?.status() === 200 ? await page.locator('a[href^="/c/demo-jordan/"]:not([href*="/go/"])').first().getAttribute('href').catch(() => null) : null;
  await ctx.close();
  return { state, creator: '/c/demo-jordan', offer: offer ? offer.split('?')[0] : null };
}

(async () => {
  const browser = await chromium.launch();
  const owner = await ownerState(browser);
  const partner = await partnerState(browser);
  failures.length = 0; // login helpers' own noise does not count; the checks below do
  const publicPages = [...PUBLIC, partner.creator, ...(partner.offer ? [partner.offer] : [])];

  for (const [label, device] of [['iphone', IPHONE], ['desktop', DESKTOP]]) {
    // Landing LCP on a throttled phone (fresh context: nothing cached, like a first visit).
    if (label === 'iphone') {
      const { ctx, page } = await newPage(browser, 'iphone-throttled', device);
      await throttle(page);
      await check('iphone-throttled', page, '/', { lcpBudget: LCP_BUDGET });
      await ctx.close();
    }
    for (const [who, state, pages] of [['visitor', null, publicPages], ['partner', partner.state, APP], ['owner', owner, ADMIN]]) {
      const { ctx, page } = await newPage(browser, label, device, state);
      for (const u of pages) await check(label, page, u);
      await ctx.close();
      console.log(`✓ ${label} ${who}: ${pages.length} pages`);
    }
  }

  // Hydration race guard: big admin pages on a very slow phone (JS cached, HTML still streaming in).
  if (process.env.E2E_SLOW !== '0') {
    const { ctx, page } = await newPage(browser, 'iphone-slow', IPHONE, owner);
    await page.goto(B + '/admin');
    const cdp = await throttle(page, { cpu: 6, latency: 100, down: 30000 });
    for (const u of ['/admin/audit', '/admin/emails', '/admin?view=demo', '/admin/audit', '/admin/emails']) {
      await page.goto(B + u, { waitUntil: 'load', timeout: 90000 }).catch((e) => fail('iphone-slow', B + u, `navigation ${e.message.slice(0, 80)}`));
      await page.waitForTimeout(700);
    }
    await cdp.detach().catch(() => {});
    await ctx.close();
    console.log('✓ slow-connection hydration: 5 loads');
  }

  await browser.close();
  console.table(rows);
  if (failures.length) { console.log(`QUALITY FAIL (${failures.length}):\n` + [...new Set(failures)].join('\n')); process.exit(1); }
  console.log(`quality: ${rows.length} page checks passed (CLS <= ${CLS_BUDGET}, landing LCP <= ${LCP_BUDGET}ms, no errors, no horizontal scroll)`);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
