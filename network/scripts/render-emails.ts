// Renders every default email template with sample values to e2e/emails/*.html (+ 390px screenshots).
// Usage: npx tsx scripts/render-emails.ts [--shots]
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_TEMPLATES } from '../lib/email-templates';
import { renderEmail, fill } from '../lib/email';

const sample: Record<string, string> = {
  brand: 'Noblevant', name: 'Osei', email: 'osei@example.com', booking_url: 'https://noblevant.com/apply/book?t=abc',
  call_time: 'Thu, Dec 3 · 2:15 PM PT', duration: '15', meeting_line: 'Google Meet (link in the invite)', gcal_url: 'https://calendar.google.com/',
  manage_url: 'https://noblevant.com/apply/book?t=abc', invite_url: 'https://noblevant.com/invite/abc123', expires: 'Dec 8, 2026',
  creator_page: 'https://noblevant.com/c/osei', links: '1. Business Registration: https://go.noblevant.com/osei/business-registration\n2. High-Yield Savings: https://go.noblevant.com/osei/high-yield-savings',
  count: '2', app_url: 'https://noblevant.com/app', net: '$490', offer: 'Business Registration', days: '7', reason: 'a traffic quality check',
  month: 'November', pending: '$980', approved: '$490', paid: '$0', clicks: '412', conversions: '3', message: 'Which platform drives most of your views?',
  reason_block: '', title: 'New application: Osei Poku', new_apps: '3', calls_today: '2', waiting: '1', top_partner: 'Osei Poku', sync: 'Matched to the cent',
  action: 'Booked', action_lower: 'booked', score: '78', audience: '35k Instagram', niche: 'personal finance', note: 'Excited to chat', admin_url: 'https://noblevant.com/admin', url: 'https://noblevant.com/x',
};

const out = path.join(process.cwd(), 'e2e', 'emails');
fs.mkdirSync(out, { recursive: true });
for (const [key, t] of Object.entries(DEFAULT_TEMPLATES)) {
  fs.writeFileSync(path.join(out, `${key}.html`), renderEmail('Noblevant', fill(t.body, sample), { footerEmail: 'partners@noblevant.com' }));
}
console.log(`rendered ${Object.keys(DEFAULT_TEMPLATES).length} templates to ${out}`);

if (process.argv.includes('--shots')) {
  (async () => {
    const { chromium } = require('playwright');
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    for (const key of process.argv.slice(3).length ? process.argv.slice(3) : ['creator_invite', 'call_booked', 'application_received', 'welcome_links', 'owner_digest']) {
      await page.goto('file://' + path.join(out, `${key}.html`));
      await page.screenshot({ path: path.join(out, `${key}-390.png`), fullPage: true });
    }
    await browser.close();
    console.log('screenshots done');
  })();
}
