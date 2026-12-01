// Visits every page as visitor, owner (2FA) and demo partner with a client timezone/viewport that differs
// from the server's, and fails on any page error, React hydration error (#418/#423/#425) or console error.
// Usage: BASE_URL=http://localhost:3500 E2E_TZ=America/Chicago node e2e/hydration.cjs
const { chromium } = require('playwright');
const crypto = require('node:crypto');
const B = process.env.BASE_URL ?? 'http://localhost:3100';
function totp(secret) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, val = 0; const out = [];
  for (const c of secret) { val = (val << 5) | A.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(); const o = h[h.length - 1] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000).padStart(6, '0');
}
const IGNORE = /net::ERR_|TUNNEL|Failed to load resource|favicons|unavatar|duckduckgo|gstatic/i;
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const timings = [];
  const mk = async (label) => {
    const ctx = await browser.newContext({
      timezoneId: process.env.E2E_TZ ?? 'America/Chicago', locale: 'en-US',
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(`[${label}] ${page.url()} :: ${m.text().slice(0, 300)}`); });
    page.on('pageerror', (e) => errors.push(`[${label}] ${page.url()} :: PAGEERROR ${e.message.slice(0, 300)}`));
    return page;
  };
  const visit = async (page, path) => {
    const t0 = Date.now();
    const r = await page.goto(B + path, { waitUntil: 'networkidle' });
    const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return n ? { ttfb: Math.round(n.responseStart), dcl: Math.round(n.domContentLoadedEventEnd) } : null; });
    timings.push({ path, status: r?.status(), ms: Date.now() - t0, ...nav });
    await page.waitForTimeout(600); // let hydration + effects run
  };
  // Visitor
  const v = await mk('visitor');
  for (const p of ['/', '/apply', '/login', '/legal', '/legal/terms', '/legal/privacy', '/legal/partner-terms', '/c/demo-jordan']) await visit(v, p);
  // Owner
  const o = await mk('owner');
  await o.goto(B + '/login'); await o.fill('[name=email]', 'owner@example.com'); await o.fill('[name=password]', 'ownerpass123'); await o.click('button:has-text("Log in")');
  await o.waitForURL(/\/login\/2fa/);
  const key = (await o.locator('text=/Key: [A-Z2-7]+/').innerText()).split('Key: ')[1].trim();
  await o.fill('[name=code]', totp(key)); await o.click('button:has-text("Verify")'); await o.waitForURL(/\/admin/);
  for (const p of ['/admin', '/admin?view=demo', '/admin/applications', '/admin/applications?tab=table', '/admin/applications?tab=invites', '/admin/partners?view=demo', '/admin/offers', '/admin/requests', '/admin/payouts', '/admin/sync', '/admin/emails', '/admin/emails?tab=templates', '/admin/settings', '/admin/audit']) await visit(o, p);
  // a partner drill-down and an email detail
  await o.goto(B + '/admin/partners?view=demo'); const pl = o.locator('a[href^="/admin/partners/"]').first(); if (await pl.count()) { await visit(o, await pl.getAttribute('href')); }
  await o.goto(B + '/admin/emails'); const el = o.locator('a[href^="/admin/emails/"]').first(); if (await el.count()) { await visit(o, await el.getAttribute('href')); }
  // Partner
  const pt = await mk('partner');
  await pt.goto(B + '/login'); await pt.fill('[name=email]', 'demo-jordan@demo.invalid'); await pt.fill('[name=password]', 'demo-password-123'); await pt.click('button:has-text("Log in")');
  await pt.waitForURL(/\/app/);
  for (const p of ['/app', '/app/offers', '/app/links', '/app/stats', '/app/payouts']) await visit(pt, p);
  await pt.waitForTimeout(11000); // one live-poll cycle
  console.table(timings);
  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
  console.log('hydration: no errors');
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
