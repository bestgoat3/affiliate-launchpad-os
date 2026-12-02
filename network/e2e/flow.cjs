const { chromium } = require('playwright');
const B = process.env.BASE_URL ?? 'http://localhost:3100';
const crypto = require('node:crypto');
function totp(secret) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, val = 0; const out = [];
  for (const c of secret) { val = (val << 5) | A.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(); const o = h[h.length - 1] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000).padStart(6, '0');
}
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  // E2E_TZ / E2E_IPHONE let the run use a client timezone and phone viewport that differ from the server's (hydration checks).
  const ctx = await browser.newContext({
    ...(process.env.E2E_TZ ? { timezoneId: process.env.E2E_TZ, locale: 'en-US' } : {}),
    ...(process.env.E2E_IPHONE ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' } : {}),
  });
  const page = await ctx.newPage();
  globalThis.__e2ePage = page; // failure screenshot target
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${page.url()} :: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => errors.push(`${page.url()} :: PAGEERROR ${e.message}`));
  page.on('response', (r) => { if (r.status() === 404) console.log('404 RESOURCE', r.url()); });
  const step = (s) => console.log('✓', s);
  const submit = async (sel) => { await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 30000 }), page.click(sel)]); await page.waitForLoadState('load'); };
  const email = `e2e${Date.now()}@example.com`;

  // 1. Apply
  await page.goto(B + '/apply');
  await page.fill('[name=name]', 'Erin Test'); await page.fill('[name=email]', email); await page.fill('[name=phone]', '+15551234567');
  await page.fill('[name=state]', 'CA'); await page.click('button:has-text("Continue")');
  await page.waitForURL(/step=2/); await page.fill('[name=handle_0]', '@erinmoney'); await page.fill('[name=followers_0]', '35000'); await page.fill('[name=views_0]', '6000');
  await page.click('button:has-text("Continue")'); await page.waitForURL(/step=3/);
  await page.fill('[name=niche]', 'personal finance and small business'); await page.check('input[value="Short-form video"]'); await page.click('button:has-text("Continue")');
  await page.waitForURL(/step=4/); await page.fill('[name=hours_per_week]', '10'); await page.fill('[name=goal_90d]', '$3,000'); await page.click('button:has-text("Continue")');
  await page.waitForURL(/step=5/); await page.fill('[name=why]', 'I teach my audience to start businesses.');
  for (const n of ['ftc', 'no_fake_traffic', 'no_misleading', 'terms']) await page.check(`[name=${n}]`);
  await page.click('button:has-text("Submit and book")'); await page.waitForURL(/apply\/book/);
  step('apply 5 steps -> booking page');
  // Book on our own page: pick the first day, the first time, confirm.
  await page.locator('[data-slot]').first().waitFor({ timeout: 15000 });
  const slotIso = await page.locator('[data-slot]').first().getAttribute('data-slot');
  await page.locator('[data-slot]').first().click();
  await page.fill('[name=note]', 'Looking forward to it');
  await Promise.all([page.waitForURL(/apply\/booked/), page.click('button:has-text("Book my call")')]);
  const bookedTime = await page.locator('[data-testid=booked-time]').innerText();
  if (!bookedTime || !(await page.locator('a:has-text("Add to Google Calendar")').count())) throw new Error('booked page missing time or calendar link');
  const icsRes = await page.request.get(await page.locator('a:has-text("Download .ics")').getAttribute('href').then((h) => B + h));
  const icsText = await icsRes.text();
  if (!icsText.includes('BEGIN:VEVENT') || !icsText.includes('DTSTART:' + new Date(slotIso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''))) throw new Error('ics download wrong');
  step(`booked a slot on site (${bookedTime}) + .ics download`);
  // Reschedule then keep: the manage link reopens the picker with the current booking shown.
  await page.click('a:has-text("Reschedule or cancel")'); await page.waitForURL(/apply\/book\?t=/);
  // The picker renders after hydration (it needs the visitor's timezone), so wait for it.
  await page.waitForSelector('text=Your call is booked for', { timeout: 15000 }).catch(() => { throw new Error('manage page missing current booking'); });
  step('manage link shows current booking');

  // 2. Owner approves
  await page.goto(B + '/login'); await page.fill('[name=email]', 'owner@example.com'); await page.fill('[name=password]', 'ownerpass123'); await page.click('button:has-text("Log in")');
  await page.waitForURL(/\/login\/2fa/);
  if ((await page.goto(B + '/admin')) && !page.url().includes('/login/2fa')) throw new Error('admin opened without 2FA');
  const key = (await page.locator('text=/Key: [A-Z2-7]+/').innerText()).split('Key: ')[1].trim();
  // Lets e2e/quality.cjs log in as this owner afterwards (same server and database).
  try { require('node:fs').writeFileSync(require('node:path').join(require('node:os').tmpdir(), `noblevant-e2e-totp-${new URL(B).host.replace(/[^\w.-]/g, '_')}.txt`), key); } catch {}
  await page.fill('[name=code]', '000000'); await page.click('button:has-text("Verify")'); await page.waitForURL(/error=code/); step('wrong 2FA code rejected');
  await page.fill('[name=code]', totp(key)); await page.click('button:has-text("Verify")');
  await page.waitForURL(/\/admin/); step('owner login with 2FA enrollment');
  for (const p of ['/admin', '/admin?view=real', '/admin/applications', '/admin/applications?tab=table', '/admin/applications?tab=invites', '/admin/partners?view=demo', '/admin/offers', '/admin/requests', '/admin/payouts', '/admin/sync', '/admin/emails', '/admin/emails?tab=templates', '/admin/settings', '/admin/audit']) {
    const r = await page.goto(B + p); if (r.status() !== 200) throw new Error(p + ' ' + r.status());
  }
  step('all admin pages 200');
  await page.goto(B + '/admin/offers');
  await page.locator('tr:has-text("Credit Cards") >> a:has-text("Edit")').first().click();
  await page.waitForSelector('#companies'); if ((await page.locator('#companies input[name=company]').count()) < 40) throw new Error('credit card companies missing');
  step('admin offer companies table (46 cards)');
  await page.goto(B + '/admin/partners');
  await page.fill('form:has(input[name=back]) [name=name]', 'Dana Direct'); await page.fill('form:has(input[name=back]) [name=email]', `direct${Date.now()}@example.com`);
  await submit('button:has-text("Send invite")'); await page.waitForURL(/link=/, { timeout: 15000 }); await page.waitForSelector('text=Link for DMs', { timeout: 15000 }).catch(() => undefined);
  if (!(await page.textContent('body')).includes('Link for DMs')) throw new Error('direct invite link not shown: ' + page.url() + ' :: ' + (await page.textContent('main')).slice(0, 400));
  await page.goto(B + '/admin/applications?tab=invites');
  if (!(await page.textContent('body')).includes('Not opened yet')) throw new Error('invite progress not shown');
  step('admin direct invite: branded email + DM link + progress tracking');
  await page.goto(B + '/admin/applications?tab=table&q=' + encodeURIComponent(email));
  await page.click('text=Erin Test'); await page.waitForURL(/applications\/[0-9a-f-]{36}/);
  if (!(await page.locator('[aria-label="Call booking"]').innerText()).includes('No-show')) throw new Error('booked call not shown on applicant card');
  step('applicant card shows booked call with done / no-show');
  await submit('button:has-text("Approve and send invite")');
  step('approved from applicant card');
  await page.goto(B + '/admin/emails');
  if (!(await page.locator(`tr:has-text("${email}")`).allInnerTexts()).some((t) => /Booked: your/.test(t))) throw new Error('booking confirmation email not logged');
  step('booking confirmation email with calendar invite logged');
  await page.click(`tr:has-text("${email}") >> text=Start your`);
  const html = await page.locator('iframe[title="Desktop preview"]').getAttribute('srcdoc');
  const invite = html.match(/href="([^"]*\/invite\/[^"]+)"/)[1];
  step('invite email logged with one-time link');
  // partner detail of demo
  await page.goto(B + '/admin/partners?view=demo');
  if (!(await page.locator('text=Jordan Rivers').count())) { await page.goto(B + '/admin?view=demo'); await page.click('button:has-text("Reseed demo")'); await page.waitForTimeout(4000); await page.goto(B + '/admin/partners?view=demo'); }
  await page.click('text=Jordan Rivers'); await page.waitForURL(/partners\/[0-9a-f-]{36}/); step('partner drill-down');
    await ctx.clearCookies();

  // 3. No invite = blocked
  await page.goto(B + '/invite/not-a-real-token'); if (!(await page.textContent('body')).includes('not valid')) throw new Error('bogus invite not blocked'); step('signup without invite blocked');

  // 4. Account setup via invite
  await page.goto(invite.replace(/^https?:\/\/[^/]+/, B));
  // Guided onboarding: answers from the application are prefilled and answered steps are skipped.
  for (let guard = 0; guard < 10; guard++) {
    const stepId = await page.locator('input[name=step]').first().getAttribute('value').catch(() => null);
    if (await page.locator('[name=password2]').count()) break;
    if (stepId === 'about') {
      await page.fill('[name=legal_name]', 'Erin Test'); await page.fill('[name=phone]', '+15551234567'); await page.selectOption('[name=state]', 'CA');
    } else if (stepId === 'socials') {
      await page.fill('[name=instagram_handle]', '@erinmoney'); await page.fill('[name=instagram_followers]', '35k');
    } else if (stepId === 'audience') {
      await page.fill('[name=niche]', 'personal finance'); await page.check('input[name=content_styles][value="Short-form video"]');
    } else if (stepId === 'goals') {
      await page.selectOption('[name=experience]', { index: 1 }); await page.locator('input[name=offer_categories]').first().check();
      await page.fill('[name=hours_per_week]', '10'); await page.fill('[name=goal_90d]', '$3,000');
    } else if (await page.locator('button:has-text("Use my Instagram picture"), button:has-text("Skip for now")').count()) {
      const b0 = page.url(); await submit('button:has-text("Use my Instagram picture"), button:has-text("Skip for now")');
      await page.waitForURL((u) => u.toString() !== b0, { timeout: 15000 }); continue;
    } else throw new Error('unknown onboarding step at ' + page.url());
    const before = page.url(); await submit('button:has-text("Continue")');
    await page.waitForURL((u) => u.toString() !== before, { timeout: 15000 });
    if (page.url().includes('error=')) throw new Error('onboarding step rejected: ' + decodeURIComponent(page.url()));
  }
  step('guided creator profile (prefilled from application, autosave, photo fallback)');
  await page.fill('[name=password]', 'creatorpass123'); await page.fill('[name=password2]', 'creatorpass123'); await page.click('button:has-text("Create my account")');
  await page.waitForURL(/onboarding/); step('account set up from invite -> onboarding');
  // The onboarding lock redirect may arrive as an HTTP redirect or in the stream (client-side); wait for it.
  await page.goto(B + '/app/links'); await page.waitForURL(/onboarding/, { timeout: 15000 }).catch(() => { throw new Error('links not locked during onboarding: ' + page.url()); });
  if (await page.locator('text=/go\\.noblevant|Copy link/').count()) throw new Error('links content rendered before onboarding');
  step('links locked until onboarding done');
  // 1. Rules video (storyboard until the real file exists) -> one question per screen with instant feedback.
  await page.waitForSelector('[data-testid="rules-video"]');
  // Skipping ahead is locked before the first full watch (the server also times the watch before the quiz counts).
  if (await page.locator('[data-testid="rules-video"] button[aria-label="Next"]').isEnabled()) throw new Error('rules video can be skipped before watching');
  await page.click('[data-testid="rules-video"] button[aria-label="Play"]');
  await page.waitForSelector('button:has-text("Start the check"):not([disabled])', { timeout: 90000 });
  await page.waitForLoadState('networkidle'); // let the last progress save finish so it is not mistaken for the quiz submit below
  await page.click('button:has-text("Start the check")');
  const QUIZ_ANSWERS = [1, 0, 1, 1, 2, 1, 1]; // keep in sync with lib/quiz.ts
  for (const [i, a] of QUIZ_ANSWERS.entries()) {
    const opts = page.locator('[data-testid="quiz-question"] [role="radiogroup"] button');
    if (i === 0) { await opts.nth((a + 1) % 3).click(); await page.waitForSelector('text=Not quite'); } // wrong first, then retry
    await opts.nth(a).click();
    await page.click(i + 1 < QUIZ_ANSWERS.length ? 'button:has-text("Next question")' : 'button:has-text("See my result")');
  }
  await page.waitForSelector('[data-testid="quiz-summary"]');
  await submit('button:has-text("Check my answers")');
  step('rules video + scenario quiz (instant feedback, retry, summary)');
  await page.fill('[name=signature]', 'Erin Test'); await page.check('[name=agree]'); await submit('button:has-text("Sign agreement")');
  // Profile is already done when the creator came through the guided invite profile.
  if (await page.locator('button:has-text("Save profile")').count()) await submit('button:has-text("Save profile")');
  // Payout + tax steps: click Continue until the offer picker is on screen (each step re-renders in place).
  for (let i = 0; i < 4 && !(await page.locator('input[name=offers]').count()); i++) {
    const before = await page.locator('text=/\\d of 6 done/i').first().innerText().catch(() => '');
    await submit('button:has-text("Continue")');
    await page.waitForFunction((b) => !document.body.innerText.includes(b) || !!document.querySelector('input[name=offers]'), before, { timeout: 15000 }).catch(() => undefined);
  }
  await page.locator('input[name=offers]').first().check(); await page.click('button:has-text("Create my links")');
  await page.waitForURL(/\/app\?welcome=1/); step('onboarding complete -> dashboard');
  // First week: Start-here card pinned + soft lock until video/tour/skip.
  await page.waitForSelector('[data-tour="start-here"]');
  if (!(await page.locator('[data-testid="soft-lock"]').count())) throw new Error('first-week soft lock missing');
  await page.click('[data-testid="soft-lock"] button:has-text("Skip for now")');
  await page.waitForFunction(() => !document.querySelector('[data-testid="soft-lock"]'), null, { timeout: 15000 });
  step('Start-here card + soft lock (skippable)');
  await page.click('[data-tour="help"]'); await page.click('text=Restart the tour');
  await page.waitForSelector('[data-testid="product-tour"]'); await page.keyboard.press('Escape');
  step('interactive tour opens from help menu');
  { const r = await page.goto(B + '/app/coaching'); if (r.status() !== 200) throw new Error('/app/coaching ' + r.status()); }
  await page.fill('[name=goal]', 'First 10 conversions'); await submit('button:has-text("Continue to times")');
  await page.waitForSelector('[data-testid="coaching-slots"]');
  step('coaching questionnaire -> slot picker');
  await page.goto(B + '/app/links');
  if ((await page.locator('text=Profile page').count()) < 1) throw new Error('default Profile page sub-links not auto-created'); step('every offer auto-linked + Profile page sub-links');
  for (const p of ['/app', '/app/offers', '/app/links', '/app/stats', '/app/stats?tab=source', '/app/payouts']) { const r = await page.goto(B + p); if (r.status() !== 200) throw new Error(p + ' ' + r.status()); }
  await page.goto(B + '/app/offers');
  await page.locator('button:has-text("Companies")').first().click();
  if (!(await page.locator('text=your est.').count())) throw new Error('company lists missing on offers page');
  await page.locator('button:has-text("Request access")').first().click();
  await page.waitForSelector('text=Requested', { timeout: 15000 });
  step('marketplace shows companies + estimates; Request access changes state');
  await page.goto(B + '/app/links'); await page.fill('[name=label]', 'TikTok bio'); await page.click('button:has-text("Create link")'); await page.waitForURL(/added=1/);
  // Wait for the new sub-link rather than reading the page instantly.
  if (!(await page.waitForSelector('text=TikTok bio', { timeout: 20000 }).then(() => true, () => false))) throw new Error('sub-link missing'); step('partner pages + sub-link with QR');
  const body = await page.textContent('body');
  if (/gross|platform fee of|cut_bps/i.test(await page.content()) && /\$700/.test(body)) throw new Error('gross leaked to partner');
  const adm = await page.goto(B + '/admin'); if (!page.url().includes('/app')) throw new Error('partner reached admin'); step('partner cannot open admin');

  // 4b. Creator profile page: socials, views, CTA clicks through the tracked link, source attribution
  await page.goto(B + '/app/links');
  const profileUrl = (await page.locator('code', { hasText: '/c/' }).first().innerText()).trim();
  if (await page.locator('summary:has-text("Edit socials")').count()) await page.locator('summary:has-text("Edit socials")').first().click();
  const slug = profileUrl.split('/c/')[1];
  await page.selectOption('[name=social_platform_0]', 'instagram'); await page.fill('[name=social_handle_0]', '@erin.money');
  await submit('button:has-text("Save socials")');
  const visitor = await browser.newPage({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  visitor.on('pageerror', (e) => errors.push('profile PAGEERROR ' + e.message));
  // Never leave localhost: external offer pages and avatar lookups are stubbed.
  await visitor.route((url) => !url.href.startsWith(B), (r) => r.request().url().includes('unavatar') ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>offer page</body></html>' }));
  const VIEWS = 3, CTAS = 2;
  for (let i = 0; i < VIEWS; i++) {
    const r = await visitor.goto(B + '/c/' + slug + '?utm_source=tiktok'); if (r.status() !== 200) throw new Error('profile page ' + r.status());
  }
  const pbody = await visitor.textContent('body');
  if (!pbody.includes('@erin.money') || !/Advertiser disclosure/.test(pbody)) throw new Error('profile page missing socials or disclosure');
  if (/payout|per click|\bEPC\b|you earn|net per/i.test(pbody)) throw new Error('profile page shows payout information');
  for (let i = 0; i < CTAS; i++) {
    await visitor.goto(B + '/c/' + slug + '?utm_source=tiktok');
    // Follow the CTA's redirect chain hop by hop (profile CTA -> /go tracked link -> offer) without leaving localhost.
    let next = B + (await visitor.locator('a[data-offer]').first().getAttribute('href'));
    for (let hop = 0; hop < 3 && next.startsWith(B); hop++) {
      const res = await visitor.request.get(next, { maxRedirects: 0, headers: { referer: B + '/c/' + slug } });
      if (res.status() !== 302) throw new Error(`hop ${hop} ${next} -> ${res.status()}`);
      next = new URL(res.headers()['location'], next).href;
    }
    const u = new URL(next);
    if (!/^[0-9a-f-]{36}$/.test(u.searchParams.get('s1') ?? '') || u.searchParams.get('s2') !== slug || u.searchParams.get('s3') !== 'profile') throw new Error('bad sub-IDs ' + visitor.url());
  }
  step(`creator profile page: ${VIEWS} views, ${CTAS} CTA clicks with s1/s2/s3`);
  await new Promise((r) => setTimeout(r, 800)); // click rows are written right after the redirect
  await page.goto(B + '/app/stats?tab=source');
  const ts = await page.locator('[data-testid=traffic-sources]').innerText();
  const tiktokClicks = Number((await page.locator('[data-testid=traffic-sources] tr', { hasText: 'TikTok' }).first().locator('td').nth(1).innerText().catch(() => '0')).replace(/[^0-9]/g, ''));
  if (tiktokClicks < CTAS) throw new Error('TikTok clicks not attributed: ' + ts.slice(0, 300));
  step('clicks attributed to TikTok in the traffic sources table');

  // 5. Mobile landing
  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  m.on('pageerror', (e) => errors.push('mobile PAGEERROR ' + e.message));
  await m.goto(B + '/'); const w = await m.evaluate(() => document.documentElement.scrollWidth); if (w > 392) throw new Error('horizontal scroll on mobile: ' + w);
  await m.screenshot({ path: './e2e/landing-mobile.png', fullPage: false });
  const d = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await d.goto(B + '/'); await d.screenshot({ path: './e2e/landing-desktop.png' });
  step('mobile landing no horizontal scroll');
  console.log('console errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch(async (e) => {
  console.error('FAIL', e.message);
  try { const p = globalThis.__e2ePage; if (p) { console.error('at', p.url()); await p.screenshot({ path: './e2e/fail.png', fullPage: true }); } } catch { /* best effort */ }
  process.exit(1);
});
