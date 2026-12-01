// Screenshots of the creator-facing flows at 390px and 1440px. Usage: BASE_URL=http://localhost:3303 node e2e/shots-flows.cjs
const { chromium } = require('playwright');
const path = require('node:path');
const B = process.env.BASE_URL ?? 'http://localhost:3303';
const OUT = path.join(__dirname);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const [w, h, tag] of [[390, 844, '390'], [1440, 900, '1440']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && !/unavatar|api\/logo|favicon/.test(m.text())) errors.push(`${tag} ${page.url()} :: ${m.text().slice(0, 160)}`); });
    // Keep everything local: unavatar/logo fetches answer 404 so fallbacks render.
    await ctx.route((u) => !u.href.startsWith(B), (r) => r.fulfill({ status: 404, body: '' }));
    const shot = async (name) => { await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, `flows-${name}-${tag}.png`), fullPage: true }); };

    await page.goto(B + '/apply'); await shot('apply-1');
    const email = `shots${Date.now()}${tag}@example.com`;
    await page.fill('[name=name]', 'Osei Poku'); await page.fill('[name=email]', email); await page.fill('[name=phone]', '+15551234567'); await page.fill('[name=state]', 'GA');
    await page.click('button:has-text("Continue")'); await page.waitForURL(/step=2/); await shot('apply-2');
    await page.fill('[name=handle_0]', '@o.pfinance_'); await page.fill('[name=followers_0]', '42000');
    await page.click('button:has-text("Continue")'); await page.waitForURL(/step=3/);
    await page.fill('[name=niche]', 'personal finance'); await page.check('input[value="Short-form video"]'); await page.check('input[value="Stories"]'); await shot('apply-3');
    await page.click('button:has-text("Continue")'); await page.waitForURL(/step=4/);
    await page.fill('[name=hours_per_week]', '8'); await page.click('button:has-text("Continue")'); await page.waitForURL(/step=5/);
    await page.fill('[name=why]', 'I teach young professionals to save and start businesses.');
    for (const n of ['ftc', 'no_fake_traffic', 'no_misleading']) await page.check(`[name=${n}]`);
    await shot('apply-5');
    await page.check('[name=terms]'); await page.click('button:has-text("Submit and book")'); await page.waitForURL(/apply\/book/);
    await page.locator('[data-slot]').first().waitFor({ timeout: 15000 }); await shot('book');
    await page.locator('[data-slot]').first().click(); await shot('book-confirm');
    await Promise.all([page.waitForURL(/apply\/booked/), page.click('button:has-text("Book my call")')]); await shot('booked');
    await page.goto(B + '/login'); await shot('login');
    await page.goto(B + '/c/demo-jordan'); await shot('creator-page');
    await page.goto(B + '/o/business-registration/demo-jordan'); await shot('bridge');
    await ctx.close();
  }
  await browser.close();
  console.log(errors.length ? 'console errors:\n' + errors.join('\n') : 'console errors: none');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
