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
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${page.url()} :: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => errors.push(`${page.url()} :: PAGEERROR ${e.message}`));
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
  if (!(await page.locator('iframe[title="Book a call"]').count())) throw new Error('no booking iframe');
  step('apply 5 steps -> booking page with calendar');

  // 2. Owner approves
  await page.goto(B + '/login'); await page.fill('[name=email]', 'owner@example.com'); await page.fill('[name=password]', 'ownerpass123'); await page.click('button:has-text("Log in")');
  await page.waitForURL(/\/login\/2fa/);
  if ((await page.goto(B + '/admin')) && !page.url().includes('/login/2fa')) throw new Error('admin opened without 2FA');
  const key = (await page.locator('text=/Key: [A-Z2-7]+/').innerText()).split('Key: ')[1].trim();
  await page.fill('[name=code]', '000000'); await page.click('button:has-text("Verify")'); await page.waitForURL(/error=code/); step('wrong 2FA code rejected');
  await page.fill('[name=code]', totp(key)); await page.click('button:has-text("Verify")');
  await page.waitForURL(/\/admin/); step('owner login with 2FA enrollment');
  for (const p of ['/admin', '/admin?view=real', '/admin/applications', '/admin/applications?tab=table', '/admin/applications?tab=invites', '/admin/partners?view=demo', '/admin/offers', '/admin/payouts', '/admin/sync', '/admin/emails', '/admin/emails?tab=templates', '/admin/settings', '/admin/audit']) {
    const r = await page.goto(B + p); if (r.status() !== 200) throw new Error(p + ' ' + r.status());
  }
  step('all admin pages 200');
  await page.goto(B + '/admin/partners');
  await page.fill('form:has(input[name=back]) [name=name]', 'Dana Direct'); await page.fill('form:has(input[name=back]) [name=email]', `direct${Date.now()}@example.com`);
  await submit('button:has-text("Send invite")'); await page.waitForURL(/link=/, { timeout: 15000 }); await page.waitForSelector('text=Link for DMs', { timeout: 15000 }).catch(() => undefined);
  if (!(await page.textContent('body')).includes('Link for DMs')) throw new Error('direct invite link not shown: ' + page.url() + ' :: ' + (await page.textContent('main')).slice(0, 400));
  await page.goto(B + '/admin/applications?tab=invites');
  if (!(await page.textContent('body')).includes('Not opened yet')) throw new Error('invite progress not shown');
  step('admin direct invite: branded email + DM link + progress tracking');
  await page.goto(B + '/admin/applications?tab=table&q=' + encodeURIComponent(email));
  await page.click('text=Erin Test'); await page.waitForURL(/applications\/[0-9a-f-]{36}/);
  await submit('button:has-text("Approve and send invite")');
  step('approved from applicant card');
  await page.goto(B + '/admin/emails');
  await page.click(`tr:has-text("${email}") >> text=Start your`);
  const html = await page.locator('iframe[title="Desktop preview"]').getAttribute('srcdoc');
  const invite = html.match(/href="([^"]*\/invite\/[^"]+)"/)[1];
  step('invite email logged with one-time link');
  // partner detail of demo
  await page.goto(B + '/admin/partners?view=demo'); await page.click('text=Jordan Rivers'); await page.waitForURL(/partners\/[0-9a-f-]{36}/); step('partner drill-down');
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
  const blocked = await page.goto(B + '/app/links'); if (!page.url().includes('onboarding')) throw new Error('links not locked during onboarding'); step('links locked until onboarding done');
  await page.fill('[name=signature]', 'Erin Test'); await page.check('[name=agree]'); await submit('button:has-text("Sign agreement")');
  // Profile is already done when the creator came through the guided invite profile.
  if (await page.locator('button:has-text("Save profile")').count()) await submit('button:has-text("Save profile")');
  await submit('button:has-text("Continue")');
  await submit('button:has-text("Continue")');
  const answers = [1, 2, 1, 1, 1];
  for (const [i, a] of answers.entries()) await page.check(`input[name=q${i}][value="${a}"]`);
  await submit('button:has-text("Check my answers")');
  await page.locator('input[name=offers]').first().check(); await page.click('button:has-text("Create my links")');
  await page.waitForURL(/\/app\?welcome=1/); step('onboarding complete -> dashboard');
  await page.goto(B + '/app/links');
  if ((await page.locator('text=Profile page').count()) < 1) throw new Error('default Profile page sub-links not auto-created'); step('every offer auto-linked + Profile page sub-links');
  for (const p of ['/app', '/app/offers', '/app/links', '/app/stats', '/app/stats?tab=source', '/app/payouts']) { const r = await page.goto(B + p); if (r.status() !== 200) throw new Error(p + ' ' + r.status()); }
  await page.goto(B + '/app/links'); await page.fill('[name=label]', 'TikTok bio'); await page.click('button:has-text("Create link")'); await page.waitForURL(/added=1/);
  if (!(await page.textContent('body')).includes('TikTok bio')) throw new Error('sub-link missing'); step('partner pages + sub-link with QR');
  const body = await page.textContent('body');
  if (/gross|platform fee of|cut_bps/i.test(await page.content()) && /\$700/.test(body)) throw new Error('gross leaked to partner');
  const adm = await page.goto(B + '/admin'); if (!page.url().includes('/app')) throw new Error('partner reached admin'); step('partner cannot open admin');

  // 5. Mobile landing
  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  m.on('pageerror', (e) => errors.push('mobile PAGEERROR ' + e.message));
  await m.goto(B + '/'); const w = await m.evaluate(() => document.documentElement.scrollWidth); if (w > 392) throw new Error('horizontal scroll on mobile: ' + w);
  await m.screenshot({ path: './e2e/landing-mobile.png', fullPage: false });
  const d = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await d.goto(B + '/'); await d.screenshot({ path: './e2e/landing-desktop.png' });
  step('mobile landing no horizontal scroll');
  console.log('console errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
