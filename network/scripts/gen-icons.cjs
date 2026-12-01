// Renders public/icon.svg into the favicon set: favicon.ico (16/32/48), icon-32/48/192/512.png, apple-touch-icon.png.
// Usage: node scripts/gen-icons.cjs   (uses the preinstalled Playwright Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const pub = path.join(__dirname, '..', 'public');
const svg = fs.readFileSync(path.join(pub, 'icon.svg'), 'utf8');

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const out = {};
  for (const s of [16, 32, 48, 180, 192, 512]) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${s}" height="${s}" `)}</body></html>`);
    out[s] = await p.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: s, height: s } });
  }
  await b.close();
  fs.writeFileSync(path.join(pub, 'icon-32.png'), out[32]);
  fs.writeFileSync(path.join(pub, 'icon-48.png'), out[48]);
  fs.writeFileSync(path.join(pub, 'icon-192.png'), out[192]);
  fs.writeFileSync(path.join(pub, 'icon-512.png'), out[512]);
  fs.writeFileSync(path.join(pub, 'apple-touch-icon.png'), out[180]);
  // ICO containing PNG-encoded 16, 32, 48 images (supported by every modern browser).
  const imgs = [16, 32, 48].map((s) => ({ s, buf: out[s] }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(imgs.length, 4);
  const dir = Buffer.alloc(16 * imgs.length);
  let offset = 6 + dir.length;
  imgs.forEach((im, i) => {
    const o = i * 16;
    dir.writeUInt8(im.s, o); dir.writeUInt8(im.s, o + 1); dir.writeUInt8(0, o + 2); dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(im.buf.length, o + 8); dir.writeUInt32LE(offset, o + 12);
    offset += im.buf.length;
  });
  fs.writeFileSync(path.join(pub, 'favicon.ico'), Buffer.concat([header, dir, ...imgs.map((x) => x.buf)]));
  console.log('icons written');
})();
