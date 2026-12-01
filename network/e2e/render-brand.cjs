// Renders static brand PNGs with the site's real fonts: node e2e/render-brand.cjs [baseUrl]
// Outputs: public/og.png (1200x630), public/apple-touch-icon.png (180), public/icon-512.png (512)
const fs = require('node:fs');
const { chromium } = require('playwright');
const B = process.argv[2] ?? 'http://localhost:3400';
const ICON = fs.readFileSync('./public/icon.svg', 'utf8');

const OG = `
<div id="og" style="position:relative;width:1200px;height:630px;overflow:hidden;background:#F7F5F2;font-family:var(--font-geist),sans-serif;color:#0E0B1A">
  <div style="position:absolute;inset:0;background:radial-gradient(55% 60% at 88% 10%,rgba(201,184,255,.85),transparent 70%),radial-gradient(45% 55% at 0% 100%,rgba(255,210,176,.7),transparent 70%),radial-gradient(40% 40% at 60% 100%,rgba(184,240,230,.6),transparent 70%)"></div>
  <div style="position:absolute;inset:0;background-image:linear-gradient(to right,rgba(14,11,26,.05) 1px,transparent 1px),linear-gradient(to bottom,rgba(14,11,26,.05) 1px,transparent 1px);background-size:60px 60px;-webkit-mask-image:radial-gradient(80% 80% at 30% 40%,#000,transparent)"></div>
  <div style="position:absolute;left:72px;top:64px;display:flex;align-items:center;gap:16px">
    <div style="width:56px;height:56px">${ICON.replace('<svg ', '<svg width="56" height="56" ')}</div>
    <div style="font-size:30px;font-weight:600;letter-spacing:-.02em">Noblevant</div>
  </div>
  <div style="position:absolute;left:72px;top:176px;width:640px">
    <div style="font-size:72px;font-weight:600;letter-spacing:-.045em;line-height:.98">Get paid like a <span style="font-family:var(--font-serif),serif;font-style:italic;font-weight:400;color:#5B2EFF">partner,</span> not a promo code.</div>
    <div style="margin-top:28px;font-size:24px;line-height:1.45;color:rgba(14,11,26,.68)">__OFFERS__ vetted finance offers. Your own tracked links. Up to <b style="color:#0E0B1A">__TOP__</b> per approved action.</div>
  </div>
  <div style="position:absolute;right:64px;top:150px;width:360px;padding:28px;border-radius:28px;background:linear-gradient(180deg,rgba(255,255,255,.85),rgba(255,255,255,.6));border:1px solid rgba(255,255,255,.95);box-shadow:inset 0 1px 0 #fff,0 30px 70px -30px rgba(91,46,255,.45),0 12px 30px -16px rgba(14,11,26,.25)">
    <div style="font-size:15px;color:rgba(14,11,26,.6)">Net earnings · this month</div>
    <div style="margin-top:8px;font-size:52px;font-weight:600;letter-spacing:-.045em;font-variant-numeric:tabular-nums">$8,412.60</div>
    <svg viewBox="0 0 300 80" width="304" height="80" style="margin-top:10px"><path d="M0 70 C30 64 50 66 75 56 S120 44 150 46 S200 30 230 24 S275 10 300 6" fill="none" stroke="#5B2EFF" stroke-width="3" stroke-linecap="round"/></svg>
    __ROWS__
    <div style="margin-top:12px;font-size:12px;color:rgba(14,11,26,.45)">Illustrative</div>
  </div>
</div>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(B + '/', { waitUntil: 'networkidle' });
  // Pull real numbers from the rendered landing page proof row.
  const nums = await page.evaluate(() => Array.from(document.querySelectorAll('dl dd')).map((d) => d.textContent.trim()));
  const rows = [['ZenBusiness', '+$490', 'Approved', '#B8F0E6', '#06463a'], ['SoFi', '+$112', 'Pending', '#FFD2B0', '#5f3200']]
    .map(([n, a, s, bg, fg]) => `<div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-radius:16px;background:rgba(255,255,255,.85);border:1px solid rgba(14,11,26,.06);font-size:16px"><span style="font-weight:500">${n}</span><span style="display:flex;gap:8px;align-items:center"><b style="font-variant-numeric:tabular-nums">${a}</b><span style="font-size:12px;padding:2px 8px;border-radius:999px;background:${bg};color:${fg}">${s}</span></span></div>`).join('');
  const html = OG.replace('__OFFERS__', nums[0] || '110+').replace('__TOP__', nums[2] || '$1,225').replace('__ROWS__', rows);
  await page.evaluate((h) => { document.body.innerHTML = h; document.body.style.margin = '0'; window.scrollTo(0, 0); }, html);
  await page.waitForTimeout(400);
  await page.locator('#og').screenshot({ path: './public/og.png' });
  for (const [file, size] of [['apple-touch-icon.png', 180], ['icon-512.png', 512]]) {
    const p = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await p.setContent(`<html><body style="margin:0;background:transparent">${ICON.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await p.screenshot({ path: `./public/${file}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  }
  console.log('rendered og.png, apple-touch-icon.png, icon-512.png; numbers:', nums.slice(0, 3));
  await browser.close();
})();
