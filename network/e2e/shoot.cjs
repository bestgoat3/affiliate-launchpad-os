// Landing screenshots for visual review: node e2e/shoot.cjs [baseUrl]
const { chromium } = require('playwright');
const B = process.argv[2] ?? 'http://localhost:3400';
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const [name, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
    const p = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text().slice(0, 160)}`); });
    await p.goto(B + '/', { waitUntil: 'networkidle' });
    // Reveal everything (scroll through so IntersectionObserver fires).
    const h = await p.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < h; y += 500) { await p.evaluate((yy) => window.scrollTo(0, yy), y); await p.waitForTimeout(60); }
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(1500);
    await p.screenshot({ path: `./e2e/landing-${name}-top.png` });
    await p.screenshot({ path: `./e2e/landing-${name}-full.png`, fullPage: true });
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(name, 'height', h, 'h-overflow', overflow);
  }
  console.log('console errors:', errors.length ? errors : 'none');
  await browser.close();
})();
