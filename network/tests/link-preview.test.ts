import './helpers';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const afterQueue: (() => unknown)[] = [];
vi.mock('next/server', async (orig) => ({ ...(await orig<any>()), after: (fn: () => unknown) => { afterQueue.push(fn); } }));

import { NextRequest } from 'next/server';
import { makePartner, offer } from './helpers';
import { q, one } from '../lib/db';
import { clearLinkCache } from '../lib/tracking';
import { createLink } from '../lib/links';
import { isPreviewBot, offerPitch } from '../lib/link-preview';
import { GET as goGET } from '../app/go/[...path]/route';
import { GET as shortGET } from '../app/l/[code]/route';
import { GET as ogCreator } from '../app/og/c/[slug]/route';
import { GET as ogLink } from '../app/og/l/[creator]/[offer]/route';
import { generateMetadata as creatorMeta } from '../app/c/[slug]/page';
import { middleware } from '../middleware';

const IMESSAGE = 'facebookexternalhit/1.1 Facebot Twitterbot/1.0';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
let ipN = 0;
const flush = async () => { while (afterQueue.length) await afterQueue.shift()!(); };
async function go(path: string, ua: string) {
  const req = new NextRequest(`http://localhost/go/${path}`, { headers: { 'user-agent': ua, 'x-forwarded-for': `198.51.100.${ipN++ % 250}` } });
  const res = await goGET(req, { params: Promise.resolve({ path: path.split('/').filter(Boolean) }) });
  await flush();
  return res;
}
const clicks = async (partnerId: string) => Number((await one(`select count(*)::int n from clicks where partner_id=$1`, [partnerId]))!.n);
const meta = (html: string, prop: string) => html.match(new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)"`))?.[1] ?? null;

beforeEach(() => { clearLinkCache(); afterQueue.length = 0; });

describe('link previews on tracked links', () => {
  it('detects preview crawlers but not in-app browsers', () => {
    for (const ua of [IMESSAGE, 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', 'Slack-ImgProxy (+https://api.slack.com/robots)', 'WhatsApp/2.23.20.0 A',
      'TelegramBot (like TwitterBot)', 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)', 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
      'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17 Safari/605.1.15 (Applebot/0.1)', 'Mozilla/5.0 (Windows NT 6.1; WOW64) SkypeUriPreview Preview/0.5',
      'Pinterest/0.2 (+http://www.pinterest.com/bot.html)', 'Mozilla/5.0 (compatible; redditbot/1.0)', 'Mozilla/5.0 (compatible; Embedly/0.2)', 'vkShare; +http://vk.com/dev/Share']) {
      expect(isPreviewBot(ua), ua).toBe(true);
    }
    for (const ua of [IPHONE, `${IPHONE} [FBAN/FBIOS;FBAV/440.0]`, `${IPHONE} Twitter for iPhone/10.0`, `${IPHONE} [Pinterest/iOS]`, `${IPHONE} LinkedInApp/9.0`, `${IPHONE} Instagram 300.0`, '']) {
      expect(isPreviewBot(ua), ua).toBe(false);
    }
  });

  it('bot UA: 200 HTML with branded Open Graph tags, no redirect, no click row (main, sub and short links)', async () => {
    const p = await makePartner(); const o = await offer();
    await q(`update partners set display_name='Jordan Rivers' where id=$1`, [p.id]);
    const { code: linkCode } = await createLink(p.id, o.id, 'TikTok Bio');
    for (const res of [await go(`${p.slug}/${o.slug}`, IMESSAGE), await go(`${p.slug}/${o.slug}/tiktok-bio`, 'WhatsApp/2.23.20.0 A')]) {
      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
      expect(res.headers.get('content-type')).toMatch(/text\/html/);
      const html = await res.text();
      expect(meta(html, 'og:title')).toBe(`${o.name} · recommended by Jordan Rivers`);
      expect(meta(html, 'og:site_name')).toBe('Noblevant');
      expect(meta(html, 'og:image')).toMatch(new RegExp(`^https?://[^/]+/og/l/${p.slug}/${o.slug}$`));
      expect(meta(html, 'twitter:card')).toBe('summary_large_image');
      expect(meta(html, 'og:description')).toBeTruthy();
      expect(meta(html, 'og:description')).not.toMatch(/\$|payout|commission|income/i);
      expect(html).toContain('rel="apple-touch-icon"');
      expect(html).not.toContain('secure.example.com');
    }

    {
      const res = await shortGET(new NextRequest(`http://localhost/l/${linkCode}`, { headers: { 'user-agent': 'TelegramBot (like TwitterBot)' } }), { params: Promise.resolve({ code: linkCode }) });
      await flush();
      expect(res.status).toBe(200);
    }
    expect(await clicks(p.id)).toBe(0);
  });

  it('normal UA: unchanged redirect with sub-IDs and a click row', async () => {
    const p = await makePartner(); const o = await offer();
    const res = await go(`${p.slug}/${o.slug}`, IPHONE);
    expect(res.status).toBe(302);
    const u = new URL(res.headers.get('location')!);
    expect(u.host).toBe('secure.example.com');
    expect(u.searchParams.get('s2')).toBe(p.slug);
    expect(u.searchParams.get('s3')).toBe('main');
    const c = (await one(`select * from clicks where id=$1`, [u.searchParams.get('s1')]))!;
    expect(c).toMatchObject({ partner_id: p.id, is_bot: false });
    expect(await clicks(p.id)).toBe(1);
  });

  it('other bots (no preview) still redirect and are recorded as bots', async () => {
    const p = await makePartner(); const o = await offer();
    const res = await go(`${p.slug}/${o.slug}`, 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
    expect(res.status).toBe(302);
    expect((await one(`select is_bot from clicks where partner_id=$1`, [p.id]))!.is_bot).toBe(true);
  });

  it('pitch never carries payouts or income claims', () => {
    expect(offerPitch(['Earn $700 per signup', 'Free to join', '40% commission', 'Opens online'], 'X', 'Y')).toBe('Free to join · Opens online.');
    expect(offerPitch([], 'Credit Cards', 'Jo')).toMatch(/Credit Cards, picked by Jo/);
  });
});

describe('creator page metadata', () => {
  it('per-creator title, neutral description, absolute-able OG image, canonical, twitter card', async () => {
    const p = await makePartner();
    await q(`update partners set display_name='Jordan Rivers' where id=$1`, [p.id]);
    const m: any = await creatorMeta({ params: Promise.resolve({ slug: p.slug }) });
    expect(m.openGraph.title).toBe("Jordan Rivers's picks · Noblevant");
    expect(m.openGraph.images[0].url).toBe(`/og/c/${p.slug}`);
    expect(m.openGraph.siteName).toBe('Noblevant');
    expect(m.alternates.canonical).toBe(`/c/${p.slug}`);
    expect(m.twitter.card).toBe('summary_large_image');
    expect(`${m.description} ${m.openGraph.description}`).not.toMatch(/\$|payout|commission|earn/i);
  });
});

describe('OG image routes', () => {
  it('creator, link and unknown cards are 1200x630 PNGs with public caching', async () => {
    const p = await makePartner(); const o = await offer();
    const res = [
      await ogCreator(new NextRequest(`http://localhost/og/c/${p.slug}`), { params: Promise.resolve({ slug: p.slug }) }),
      await ogLink(new NextRequest(`http://localhost/og/l/${p.slug}/${o.slug}`), { params: Promise.resolve({ creator: p.slug, offer: o.slug }) }),
      await ogCreator(new NextRequest('http://localhost/og/c/nobody-here'), { params: Promise.resolve({ slug: 'nobody-here' }) }),
      await ogLink(new NextRequest('http://localhost/og/l/nobody/none'), { params: Promise.resolve({ creator: 'nobody', offer: 'none' }) }),
    ];
    for (const r of res) {
      expect(r.status).toBe(200);
      expect(r.headers.get('content-type')).toBe('image/png');
      expect(r.headers.get('cache-control')).toBe('public, max-age=3600, s-maxage=86400');
      const buf = Buffer.from(await r.arrayBuffer());
      expect(buf.subarray(1, 4).toString()).toBe('PNG');
      expect(buf.readUInt32BE(16)).toBe(1200);
      expect(buf.readUInt32BE(20)).toBe(630);
    }
    expect(await clicks(p.id)).toBe(0);
  }, 120_000);
});

describe('middleware', () => {
  it('www. host -> 308 to the apex with the same path and query', () => {
    const res = middleware(new NextRequest('https://www.noblevant.com/c/jordan?utm_source=x', { headers: { host: 'www.noblevant.com' } }));
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('https://noblevant.com/c/jordan?utm_source=x');
  });
});
