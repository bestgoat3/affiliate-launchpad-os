#!/usr/bin/env node
// Public-page QA harness. Usage:
//   BASE_URL=http://localhost:3310 node qa/harness.cjs
// Env: BASE_URL (default http://localhost:3310), QA_OUT (default qa/out), CREATOR_SLUG (default demo-jordan),
//      QA_PAGES (comma list of extra paths), LIGHTHOUSE=0 to skip Lighthouse, CHROME_PATH (for Lighthouse).
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const BASE = (process.env.BASE_URL || 'http://localhost:3310').replace(/\/$/, '');
const OUT = path.resolve(process.env.QA_OUT || path.join(__dirname, 'out'));
const CREATOR = process.env.CREATOR_SLUG || 'demo-jordan';
const CHROME = process.env.CHROME_PATH || '/opt/pw-browsers/chromium';
const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'desktop', width: 1440, height: 900, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
];
fs.mkdirSync(path.join(OUT, 'screens'), { recursive: true });

// ---------- in-page audit (runs in the browser) ----------
const INIT = () => {
  window.__qa = { cls: 0, shifts: [], lcp: 0, lcpEl: null };
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) {
        if (e.hadRecentInput) continue;
        window.__qa.cls += e.value;
        const src = (e.sources || []).map((s) => s.node && s.node.nodeType === 1 ? s.node : s.node && s.node.parentElement).filter(Boolean);
        window.__qa.shifts.push({ value: +e.value.toFixed(4), t: Math.round(e.startTime), nodes: src });
      }
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => {
      const es = l.getEntries(); const e = es[es.length - 1];
      if (e) { window.__qa.lcp = e.renderTime || e.loadTime || e.startTime; window.__qa.lcpEl = e.element || null; }
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {}
};

const AUDIT = ({ mobile }) => {
  const sel = (el) => {
    if (!el || el.nodeType !== 1) return null;
    const parts = [];
    for (let n = el, d = 0; n && n.nodeType === 1 && d < 4; n = n.parentElement, d++) {
      if (n.id) { parts.unshift('#' + CSS.escape(n.id)); break; }
      let s = n.tagName.toLowerCase();
      const cls = [...n.classList].filter((c) => !/[:\[\/]/.test(c)).slice(0, 2);
      if (cls.length) s += '.' + cls.map((c) => CSS.escape(c)).join('.');
      const sib = n.parentElement ? [...n.parentElement.children].filter((c) => c.tagName === n.tagName) : [];
      if (sib.length > 1) s += `:nth-of-type(${sib.indexOf(n) + 1})`;
      parts.unshift(s);
      if (n.tagName === 'BODY') break;
    }
    return parts.join(' > ');
  };
  const txt = (el) => (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const visible = (el) => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0;
  };
  const out = {};
  const vw = document.documentElement.clientWidth;
  out.title = document.title || null;
  out.metaDescription = document.querySelector('meta[name="description"]')?.content || null;
  out.metaDescriptionInHead = !!document.head.querySelector('meta[name="description"]');
  out.titleInHead = !!document.head.querySelector('title');
  out.lang = document.documentElement.lang || null;
  out.h1Count = document.querySelectorAll('h1').length;

  // Horizontal overflow: report outermost offending elements.
  out.scrollWidth = document.documentElement.scrollWidth; out.clientWidth = vw;
  const over = [];
  for (const el of document.body.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || (r.right <= vw + 1 && r.left >= -1)) continue;
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed' && cs.pointerEvents === 'none') continue;
    let clipped = false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ps = getComputedStyle(p); if (/(hidden|clip|auto|scroll)/.test(ps.overflowX)) { clipped = true; break; }
    }
    if (clipped) continue;
    const parentOver = el.parentElement && el.parentElement !== document.body && (() => { const pr = el.parentElement.getBoundingClientRect(); return pr.right > vw + 1 || pr.left < -1; })();
    if (!parentOver) over.push({ sel: sel(el), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), text: txt(el).slice(0, 40) });
  }
  out.overflow = { pageOverflows: document.documentElement.scrollWidth > vw + 1, elements: over.slice(0, 15) };

  // Images
  out.images = [...document.querySelectorAll('img')].map((i) => ({
    sel: sel(i), src: (i.currentSrc || i.src || '').slice(0, 120),
    noAlt: !i.hasAttribute('alt'), noDims: !(i.getAttribute('width') && i.getAttribute('height')) && !(i.style.width && i.style.height),
    natural: [i.naturalWidth, i.naturalHeight], rendered: [Math.round(i.getBoundingClientRect().width), Math.round(i.getBoundingClientRect().height)],
  })).filter((i) => i.noAlt || i.noDims);

  // Accessible names
  const accName = (el) => {
    const lb = el.getAttribute('aria-labelledby');
    if (lb) { const t = lb.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim(); if (t) return t; }
    if (el.getAttribute('aria-label')?.trim()) return el.getAttribute('aria-label').trim();
    if (el.labels && el.labels.length) { const t = [...el.labels].map((l) => l.textContent).join(' ').trim(); if (t) return t; }
    if (/^(INPUT)$/.test(el.tagName) && /^(submit|button|reset)$/.test(el.type) && el.value) return el.value;
    const t = (el.textContent || '').trim(); if (t) return t;
    const img = el.querySelector('img[alt]:not([alt=""]), svg title, svg[aria-label]');
    if (img) return img.getAttribute('alt') || img.getAttribute('aria-label') || img.textContent;
    if (el.title) return el.title;
    if (el.placeholder) return '(placeholder only) ' + el.placeholder;
    return '';
  };
  const ctrls = document.querySelectorAll('a[href], button, [role=button], [role=link], input:not([type=hidden]), select, textarea, summary');
  out.unnamed = []; out.placeholderOnly = [];
  for (const el of ctrls) {
    if (!visible(el) && !(el.tagName === 'INPUT' && /checkbox|radio/.test(el.type))) continue;
    const n = accName(el);
    if (!n) out.unnamed.push({ sel: sel(el), tag: el.tagName.toLowerCase(), html: el.outerHTML.slice(0, 140) });
    else if (n.startsWith('(placeholder only)')) out.placeholderOnly.push({ sel: sel(el), name: n });
  }

  // Tap targets (mobile only). Inline links inside running text are flagged separately (WCAG 2.5.8 exception).
  out.tapTargets = [];
  if (mobile) {
    for (const el of ctrls) {
      if (!visible(el)) continue;
      if (el.tagName === 'INPUT' && /checkbox|radio/.test(el.type)) {
        const lab = el.closest('label') || (el.labels && el.labels[0]);
        const r = (lab || el).getBoundingClientRect();
        if (r.height < 44) out.tapTargets.push({ sel: sel(el), w: Math.round(r.width), h: Math.round(r.height), inline: false, text: lab ? txt(lab).slice(0, 30) : '' });
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width >= 44 && r.height >= 44) continue;
      const parent = el.parentElement;
      const inline = getComputedStyle(el).display === 'inline' && parent && (parent.textContent || '').trim().length > (el.textContent || '').trim().length + 15;
      out.tapTargets.push({ sel: sel(el), w: Math.round(r.width), h: Math.round(r.height), inline, text: txt(el).slice(0, 30) });
    }
  }

  // Basic contrast: text color vs the first opaque ancestor background (alpha-blended).
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (top, bot) => { const a = top[3]; return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]; };
  const bgOf = (el) => {
    const layers = []; let gradient = false;
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') gradient = true;
      const c = parse(cs.backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    let base = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) base = blend(layers[i], base);
    return { bg: base, gradient };
  };
  out.contrast = [];
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    if (!t.textContent.trim()) continue;
    const el = t.parentElement; if (!el || seen.has(el) || !visible(el)) continue; seen.add(el);
    if (el.closest('[aria-hidden=true], script, style, noscript')) continue;
    const cs = getComputedStyle(el);
    let fg = parse(cs.color); if (!fg) continue;
    let op = 1; for (let n = el; n; n = n.parentElement) op *= +getComputedStyle(n).opacity;
    const { bg, gradient } = bgOf(el);
    fg = blend([fg[0], fg[1], fg[2], fg[3] * op], bg);
    const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize); const bold = +cs.fontWeight >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const need = large ? 3 : 4.5;
    if (ratio < need) out.contrast.push({ sel: sel(el), text: t.textContent.trim().slice(0, 40), ratio: +ratio.toFixed(2), need, fontSize: size, fg: `rgb(${fg.slice(0, 3).map(Math.round).join(',')})` + (op < 1 ? ` (opacity ${+op.toFixed(2)})` : ''), bg: `rgb(${bg.slice(0, 3).map(Math.round).join(',')})`, bgImageInStack: gradient });
  }
  out.contrast.sort((a, b) => a.ratio - b.ratio);

  out.cls = +window.__qa.cls.toFixed(4);
  out.shifts = window.__qa.shifts.filter((s) => s.value >= 0.001).slice(0, 10).map((s) => ({ value: s.value, t: s.t, nodes: s.nodes.map(sel) }));
  out.lcpMs = Math.round(window.__qa.lcp);
  out.lcpEl = sel(window.__qa.lcpEl);
  return out;
};

// ---------- runner ----------
async function discover(browser) {
  const pages = ['/', '/apply', '/login', '/legal/terms', '/legal/privacy', '/legal/partner-terms', '/legal/disclosures'];
  const ctx = await browser.newContext(); const p = await ctx.newPage();
  try {
    const r = await p.goto(`${BASE}/c/${CREATOR}`, { waitUntil: 'domcontentloaded' });
    if (r && r.ok()) {
      pages.push(`/c/${CREATOR}`);
      const hrefs = await p.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
      const bridge = hrefs.find((h) => /\/o\/[^/]+\/[^/?]+/.test(h || ''));
      const goOffer = hrefs.map((h) => (h || '').match(new RegExp(`/c/${CREATOR}/go/([^/?#]+)`))).find(Boolean);
      const cand = bridge ? new URL(bridge, BASE).pathname : goOffer ? `/o/${goOffer[1]}/${CREATOR}` : null;
      if (cand) { const br = await p.request.get(BASE + cand, { maxRedirects: 0 }); if (br.status() === 200) pages.push(cand); }
    }
  } catch (e) { console.warn('discover:', e.message); }
  await ctx.close();
  for (const x of (process.env.QA_PAGES || '').split(',').filter(Boolean)) pages.push(x);
  return pages;
}

async function auditPage(browser, vp, route) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  const res = { route, viewport: vp.name, consoleErrors: [], failedRequests: [], jsBytes: 0, jsFiles: 0, totalBytes: 0 };
  page.on('console', (m) => { if (m.type() === 'error') res.consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => res.consoleErrors.push('PAGEERROR ' + e.message.slice(0, 300)));
  page.on('requestfailed', (r) => res.failedRequests.push({ url: r.url().slice(0, 160), error: r.failure()?.errorText }));
  const sizes = [];
  page.on('requestfinished', (r) => sizes.push(r.sizes().then((s) => ({ type: r.resourceType(), bytes: s.responseBodySize + s.responseHeadersSize })).catch(() => null)));
  page.on('response', (r) => { if (r.status() >= 400) res.failedRequests.push({ url: r.url().slice(0, 160), status: r.status() }); });
  const t0 = Date.now();
  const resp = await page.goto(BASE + route, { waitUntil: 'load', timeout: 45000 });
  res.status = resp?.status(); res.finalUrl = page.url().replace(BASE, '');
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  // Scroll through to trigger lazy content/late shifts, then back up.
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); } window.scrollTo(0, 0); });
  await page.waitForTimeout(800);
  res.loadMs = Date.now() - t0;
  Object.assign(res, await page.evaluate(AUDIT, { mobile: vp.isMobile }));
  for (const s of (await Promise.all(sizes)).filter(Boolean)) { res.totalBytes += s.bytes; if (s.type === 'script') { res.jsBytes += s.bytes; res.jsFiles++; } }
  const shot = `screens/${route.replace(/^\//, '').replace(/[^\w-]+/g, '_') || 'home'}-${vp.name}.png`;
  await page.screenshot({ path: path.join(OUT, shot), fullPage: true });
  res.screenshot = shot;
  await ctx.close();
  return res;
}

function lighthouse(route, preset) {
  if (process.env.LIGHTHOUSE === '0') return { skipped: 'LIGHTHOUSE=0' };
  const file = path.join(OUT, `lh-${route.replace(/^\//, '').replace(/[^\w-]+/g, '_') || 'home'}-${preset}.json`);
  const args = ['-y', 'lighthouse@12.8.2', BASE + route, '--quiet', '--output=json', `--output-path=${file}`, `--chrome-flags=--headless=new --no-sandbox`, '--only-categories=performance,accessibility,best-practices,seo'];
  if (preset === 'desktop') args.push('--preset=desktop');
  try {
    execFileSync('npx', args, { env: { ...process.env, CHROME_PATH: CHROME }, stdio: 'pipe', timeout: 180000 });
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    const cat = Object.fromEntries(Object.entries(j.categories).map(([k, v]) => [k, Math.round(v.score * 100)]));
    const a = j.audits;
    const failing = Object.values(a).filter((x) => x.score !== null && x.score < 0.9 && ['binary', 'numeric'].includes(x.scoreDisplayMode) && (x.details?.items?.length || x.numericValue)).map((x) => ({ id: x.id, title: x.title, score: x.score, display: x.displayValue, items: (x.details?.items || []).slice(0, 5).map((i) => i.node?.selector || i.url || i.label || i.source?.url || '').filter(Boolean) }));
    return { categories: cat, lcp: a['largest-contentful-paint']?.displayValue, cls: a['cumulative-layout-shift']?.displayValue, tbt: a['total-blocking-time']?.displayValue, fcp: a['first-contentful-paint']?.displayValue, failing, file: path.basename(file) };
  } catch (e) { return { error: (e.stderr?.toString() || e.message).slice(-400) }; }
}

// ---------- findings + report ----------
function findings(results, lhResults) {
  const F = [];
  const add = (prio, r, what, detail) => F.push({ prio, page: r.route, viewport: r.viewport, what, detail });
  for (const r of results) {
    if (r.error) { add(1, r, 'page failed to load', r.error); continue; }
    if (r.status >= 400) add(1, r, `HTTP ${r.status}`, r.finalUrl);
    const host = new URL(BASE).host;
    const external = (u) => { try { return new URL(u).host !== host; } catch { return false; } };
    const extFails = r.failedRequests.filter((f) => external(f.url));
    r.consoleErrors.forEach((e) => add(/Failed to load resource: net::ERR_(TUNNEL|NAME|PROXY|CONNECTION)/.test(e) && extFails.length ? 3 : 1, r, 'console error', e));
    r.failedRequests.forEach((f) => external(f.url)
      ? add(3, r, 'third-party request failed (may be sandbox network)', `${f.status || f.error} ${f.url}`)
      : add(f.error && /ABORTED/.test(f.error) ? 3 : 1, r, 'failed request', `${f.status || f.error} ${f.url}`));
    if (r.overflow.pageOverflows) add(1, r, `horizontal overflow (scrollWidth ${r.scrollWidth} > ${r.clientWidth})`, r.overflow.elements.slice(0, 5).map((e) => `${e.sel} [${e.left}..${e.right}px]`).join('; '));
    if (r.cls >= 0.1) add(1, r, `CLS ${r.cls}`, r.shifts.map((s) => `${s.value}@${s.t}ms ${s.nodes.join(',')}`).join('; '));
    else if (r.cls >= 0.02) add(3, r, `CLS ${r.cls}`, r.shifts.map((s) => `${s.value}@${s.t}ms ${s.nodes.join(',')}`).join('; '));
    if (r.lcpMs > 2500) add(2, r, `LCP ${r.lcpMs}ms (local)`, r.lcpEl);
    if (!r.title) add(2, r, 'missing <title>', '');
    if (!r.metaDescription) add(2, r, 'missing meta description', '');
    else if (!r.metaDescriptionInHead) add(2, r, 'meta description rendered in <body>, not <head> (streamed metadata; non-JS crawlers/Lighthouse may miss it)', r.metaDescription.slice(0, 60));
    if (r.h1Count !== 1) add(3, r, `h1 count = ${r.h1Count}`, '');
    r.unnamed.forEach((u) => add(1, r, `${u.tag} without accessible name`, `${u.sel} :: ${u.html}`));
    r.placeholderOnly.forEach((u) => add(2, r, 'input labelled only by placeholder', `${u.sel} (${u.name})`));
    r.images.forEach((i) => add(i.noAlt ? 1 : 3, r, `img ${[i.noAlt && 'no alt', i.noDims && 'no width/height'].filter(Boolean).join(', ')}`, `${i.sel} ${i.src}`));
    const hardContrast = r.contrast.filter((c) => !c.bgImageInStack);
    const softContrast = r.contrast.filter((c) => c.bgImageInStack);
    hardContrast.slice(0, 8).forEach((c) => add(c.ratio < 3 ? 1 : 2, r, `contrast ${c.ratio}:1 < ${c.need}`, `${c.sel} "${c.text}" ${c.fg} on ${c.bg} ${c.fontSize}px`));
    if (hardContrast.length > 8) add(2, r, `+${hardContrast.length - 8} more contrast failures`, 'see report.json');
    if (softContrast.length) add(3, r, `${softContrast.length} possible contrast failures over background-image (verify manually)`, softContrast.slice(0, 3).map((c) => `${c.sel} ${c.ratio}:1`).join('; '));
    const tt = r.tapTargets.filter((t) => !t.inline);
    tt.slice(0, 8).forEach((t) => add(t.h < 32 ? 2 : 3, r, `tap target ${t.w}x${t.h}px < 44`, `${t.sel} "${t.text}"`));
    if (tt.length > 8) add(3, r, `+${tt.length - 8} more small tap targets`, 'see report.json');
    if (r.jsBytes > 350 * 1024) add(2, r, `JS ${Math.round(r.jsBytes / 1024)}KB over the wire`, `${r.jsFiles} files`);
  }
  const byDesc = {}, byTitle = {};
  for (const r of results.filter((x) => !x.error && x.viewport === 'desktop')) { (byDesc[r.metaDescription] ||= []).push(r.route); (byTitle[r.title] ||= []).push(r.route); }
  for (const [d, rs] of Object.entries(byDesc)) if (rs.length > 1) F.push({ prio: 3, page: rs.join(', '), viewport: 'all', what: `same meta description on ${rs.length} pages`, detail: d.slice(0, 80) });
  for (const [t, rs] of Object.entries(byTitle)) if (rs.length > 1) F.push({ prio: 3, page: rs.join(', '), viewport: 'all', what: `same <title> on ${rs.length} pages`, detail: t });
  for (const x of lhResults || []) for (const f of x.result.failing || []) {
    if (['bf-cache', 'network-dependency-tree-insight', 'max-potential-fid'].includes(f.id)) continue;
    const perf = ['largest-contentful-paint', 'total-blocking-time', 'interactive', 'first-contentful-paint', 'speed-index'].includes(f.id);
    F.push({ prio: perf ? 3 : 2, page: x.route, viewport: 'lighthouse-' + x.preset, what: `lighthouse ${f.id}${f.display ? ' (' + f.display + ')' : ''}`, detail: f.items.join(', ') });
  }
  // Collapse repeats: same page + same kind of issue on sibling elements (nth-of-type stripped), across viewports.
  const norm = (d) => String(d).replace(/:nth-of-type\(\d+\)/g, '').replace(/"[^"]*"/g, '""').replace(/https?:\/\/\S+/g, (u) => u.replace(/\?.*/, '?…'));
  const map = new Map();
  for (const f of F) {
    const k = [f.page, f.what.replace(/[\d.]+(px|:1|ms)?/g, '#'), norm(f.detail)].join('|');
    const m = map.get(k);
    if (!m) { map.set(k, { ...f, count: 1, viewports: new Set([f.viewport]) }); continue; }
    m.count++; m.viewports.add(f.viewport); m.prio = Math.min(m.prio, f.prio);
  }
  return [...map.values()].map(({ viewports, ...f }) => ({ ...f, viewport: [...viewports].join('+') }))
    .sort((a, b) => a.prio - b.prio || a.page.localeCompare(b.page));
}

function markdown(results, F, lh, pages) {
  const L = [`# QA report`, ``, `Base: ${BASE}  ·  ${new Date().toISOString()}  ·  pages: ${pages.join(', ')}`, ``, `## Summary per page`, ``,
    `| page | vp | status | console err | failed req | overflow | CLS | LCP ms | JS KB | unnamed | contrast | small taps | title | desc |`, `|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`];
  for (const r of results) {
    if (r.error) { L.push(`| ${r.route} | ${r.viewport} | ERROR | | | | | | | | | | | |`); continue; }
    L.push(`| ${r.route} | ${r.viewport} | ${r.status} | ${r.consoleErrors.length} | ${r.failedRequests.length} | ${r.overflow.pageOverflows ? 'YES' : '-'} | ${r.cls} | ${r.lcpMs} | ${Math.round(r.jsBytes / 1024)} | ${r.unnamed.length} | ${r.contrast.length} | ${r.tapTargets.filter((t) => !t.inline).length} | ${r.title ? 'ok' : 'MISSING'} | ${r.metaDescription ? 'ok' : 'MISSING'} |`);
  }
  if (lh.length) {
    L.push('', '## Lighthouse', '');
    for (const x of lh) {
      if (x.result.skipped || x.result.error) { L.push(`- ${x.route} (${x.preset}): ${x.result.skipped || 'error: ' + x.result.error}`); continue; }
      const c = x.result.categories;
      L.push(`- **${x.route}** (${x.preset}): perf ${c.performance}, a11y ${c.accessibility}, best ${c['best-practices']}, seo ${c.seo} · LCP ${x.result.lcp}, CLS ${x.result.cls}, TBT ${x.result.tbt}`);
      for (const f of x.result.failing.slice(0, 8)) L.push(`  - ${f.id}${f.display ? ` (${f.display})` : ''}${f.items.length ? ': ' + f.items.join(', ').slice(0, 200) : ''}`);
    }
  }
  L.push('', '## Findings (P1 = fix first)', '');
  for (const f of F) L.push(`- **P${f.prio}** \`${f.page}\` [${f.viewport}] ${f.what}${f.count > 1 ? ` (x${f.count})` : ''}${f.detail ? ` — \`${String(f.detail).slice(0, 300).replace(/`/g, "'")}\`` : ''}`);
  return L.join('\n') + '\n';
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const pages = await discover(browser);
  console.log('pages:', pages.join(' '));
  const results = [];
  for (const route of pages) for (const vp of VIEWPORTS) {
    process.stdout.write(`audit ${route} @${vp.name} ... `);
    try { const r = await auditPage(browser, vp, route); results.push(r); console.log(`ok (cls ${r.cls}, lcp ${r.lcpMs}ms, js ${Math.round(r.jsBytes / 1024)}KB)`); }
    catch (e) { results.push({ route, viewport: vp.name, error: e.message }); console.log('ERROR', e.message); }
  }
  await browser.close();
  const lh = [];
  if (process.env.LIGHTHOUSE !== '0') {
    lhLoop: for (const route of pages) for (const preset of ['mobile', 'desktop']) {
      process.stdout.write(`lighthouse ${route} ${preset} ... `);
      let result = lighthouse(route, preset);
      if (result.error && /NO_NAVSTART|NO_FCP|interstitial|PROTOCOL_TIMEOUT/.test(result.error)) result = lighthouse(route, preset);
      lh.push({ route, preset, result });
      console.log(result.categories ? JSON.stringify(result.categories) : result.error ? 'error' : 'skipped');
      if (result.error && /not found|ENOTFOUND|E404|EAI_AGAIN|ECONN/i.test(result.error)) { console.log('lighthouse unavailable, skipping rest'); break lhLoop; }
    }
  }
  const F = findings(results, lh);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ base: BASE, at: new Date().toISOString(), pages, results, lighthouse: lh, findings: F }, null, 2));
  fs.writeFileSync(path.join(OUT, 'report.md'), markdown(results, F, lh, pages));
  console.log(`\n${F.filter((f) => f.prio === 1).length} P1, ${F.filter((f) => f.prio === 2).length} P2, ${F.filter((f) => f.prio === 3).length} P3 findings`);
  console.log('report:', path.join(OUT, 'report.md'));
})().catch((e) => { console.error(e); process.exit(1); });
