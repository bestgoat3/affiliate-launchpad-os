// Screenshots of /admin/insights (1440) and a generated media kit (390). BASE_URL defaults to :3610.
const { chromium } = require('playwright');
const crypto = require('node:crypto');
const B = process.env.BASE_URL ?? 'http://localhost:3610';
const OUT = process.env.OUT ?? '/tmp/claude-0/j';
function totp(secret) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, val = 0; const out = [];
  for (const c of secret) { val = (val << 5) | A.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(); const o = h[h.length - 1] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000).padStart(6, '0');
}
(async () => {
  require('node:fs').mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(B + '/login'); await page.fill('[name=email]', 'owner@example.com'); await page.fill('[name=password]', 'ownerpass123'); await page.click('button:has-text("Log in")');
  await page.waitForURL(/2fa/); const key = (await page.locator('text=/Key: [A-Z2-7]+/').innerText()).split('Key: ')[1].trim();
  await page.fill('[name=code]', totp(key)); await page.click('button:has-text("Verify")'); await page.waitForURL(/\/admin/);
  await page.goto(B + '/admin/insights?view=demo&range=all'); await page.waitForLoadState('networkidle');
  await page.screenshot({ path: `${OUT}/insights-1440.png`, fullPage: true });
  await page.goto(B + '/admin/insights?tab=kits&view=demo');
  await page.fill('[name=title]', 'Noblevant creator network'); await page.selectOption('[name=range]', 'all');
  await Promise.all([page.waitForURL(/kit=/), page.click('button:has-text("Create report link")')]);
  const link = await page.inputValue('input[aria-label="Report link"]');
  const m = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  m.on('pageerror', (e) => errs.push('kit: ' + e.message));
  const r = await m.goto(link.replace(/^https?:\/\/[^/]+/, B)); await m.waitForLoadState('networkidle');
  await m.screenshot({ path: `${OUT}/media-kit-390.png`, fullPage: true });
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const body = await m.textContent('body');
  console.log('matches', (body.match(/.{25}(Jordan|Rivers|@).{25}/g) || []).slice(0, 6));
  console.log('kit status', r.status(), 'overflow', overflow, 'leaks demo names?', /Jordan|Rivers|@/.test(body.replace(/partners@[a-z.]+/g, '')), 'errors', errs);
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
