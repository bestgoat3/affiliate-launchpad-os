import './helpers';
import { describe, it, expect } from 'vitest';
import { classifySource, normalizeSource, SOURCE_KEYS } from '../lib/sources';
import { normalizeSocials } from '../lib/socials';
import { resolveLink, logClick, destinationFor, clearLinkCache } from '../lib/tracking';
import { createLink } from '../lib/links';
import { loadCreatorPage, recordPageEvent, avatarSources, cleanAvatarUrl } from '../lib/creator-page';
import { asPartner, q, one } from '../lib/db';
import { makePartner, offer } from './helpers';

const UA = {
  ig: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 323.0.0.35.65 (iPhone15,2; iOS 17_4)',
  tiktok: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_33.1.0 BytedanceWebview/d8a21c6',
  fb: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0.0.38.108]',
  snap: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Snapchat/12.80.0.40 (like Safari/8617.2.4.10.8)',
  threads: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Barcelona 307.0.0.31.110',
  linkedin: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [LinkedInApp]/9.29.6155',
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
};

describe('traffic source classifier', () => {
  it('utm_source wins, with aliases', () => {
    expect(classifySource({ utmSource: 'IG', ua: UA.tiktok })).toBe('instagram');
    expect(classifySource({ utmSource: 'tt' })).toBe('tiktok');
    expect(classifySource({ utmSource: 'newsletter' })).toBe('email');
    expect(classifySource({ utmSource: 'twitter' })).toBe('x');
    expect(classifySource({ utmSource: 'someblog' })).toBe('other');
  });
  it('our own ?src= hand-off beats the UA and referrer', () => {
    expect(classifySource({ src: 'youtube', ua: UA.ig, referrer: 'https://noblevant.com/c/x' })).toBe('youtube');
    expect(classifySource({ src: 'javascript:alert(1)', ua: UA.chrome })).toBe('direct');
  });
  it('detects in-app browsers', () => {
    expect(classifySource({ ua: UA.ig })).toBe('instagram');
    expect(classifySource({ ua: UA.tiktok })).toBe('tiktok');
    expect(classifySource({ ua: UA.fb })).toBe('facebook');
    expect(classifySource({ ua: UA.snap })).toBe('snapchat');
    expect(classifySource({ ua: UA.threads })).toBe('threads');
    expect(classifySource({ ua: UA.linkedin })).toBe('linkedin');
  });
  it('maps referrer hosts', () => {
    const r = (u: string) => classifySource({ ua: UA.chrome, referrer: u });
    expect(r('https://t.co/abc')).toBe('x');
    expect(r('https://www.youtube.com/watch?v=1')).toBe('youtube');
    expect(r('https://youtu.be/1')).toBe('youtube');
    expect(r('https://l.instagram.com/?u=x')).toBe('instagram');
    expect(r('https://www.tiktok.com/@a')).toBe('tiktok');
    expect(r('https://l.facebook.com/l.php')).toBe('facebook');
    expect(r('https://www.google.co.uk/')).toBe('google');
    expect(r('https://www.bing.com/search')).toBe('bing');
    expect(r('https://old.reddit.com/r/x')).toBe('reddit');
    expect(r('https://www.threads.net/@a')).toBe('threads');
    expect(r('https://wa.me/1')).toBe('whatsapp');
    expect(r('https://t.me/x')).toBe('telegram');
    expect(r('https://discord.com/channels/1')).toBe('discord');
    expect(r('https://mail.google.com/mail/u/0')).toBe('email');
    expect(r('https://outlook.live.com/mail')).toBe('email');
    expect(r('https://linktr.ee/someone')).toBe('link-in-bio');
    expect(r('https://stan.store/someone')).toBe('link-in-bio');
    expect(r('https://example.org/post')).toBe('other');
    expect(r('')).toBe('direct');
    expect(classifySource({ ua: UA.chrome, referrer: 'https://noblevant.com/c/x', ownHosts: ['noblevant.com'] })).toBe('direct');
  });
  it('always returns a known key', () => {
    for (const s of ['TikTok', 'www.weird.com', '', null, 'ig']) expect(SOURCE_KEYS).toContain(normalizeSource(s as any));
  });
});

describe('socials', () => {
  it('normalizes handles and builds safe profile URLs', () => {
    const s = normalizeSocials([
      { platform: 'TikTok', handle: '@@money.maya' },
      { platform: 'Instagram', handle: 'https://instagram.com/maya_saves' },
      { platform: 'YouTube', handle: '', url: 'javascript:alert(1)' },
      { platform: 'X', handle: '<script>' },
    ]);
    expect(s[0]).toEqual({ platform: 'tiktok', handle: 'money.maya', url: 'https://www.tiktok.com/@money.maya' });
    expect(s[1].platform).toBe('instagram');
    expect(s[1].handle).toBe('maya_saves');
    expect(s.every((x) => !x.url || x.url.startsWith('https://') || x.url.startsWith('http://'))).toBe(true);
    expect(s.find((x) => x.platform === 'x')?.handle).toBe('script');
  });
});

describe('creator profile page tracking end to end', () => {
  it('N page views + M CTA clicks record correct rows; clicks carry source and s1/s2/s3', async () => {
    const p = await makePartner();
    await q(`update partners set socials=$2 where id=$1`, [p.id, JSON.stringify(normalizeSocials([{ platform: 'TikTok', handle: '@osei.money' }]))]);
    const o = await offer('business-registration');
    const page = (await loadCreatorPage(p.slug))!;
    expect(page.partner.socials[0]).toMatchObject({ platform: 'tiktok', handle: 'osei.money' });
    expect(page.offers.some((x) => x.slug === o.slug)).toBe(true);
    expect(JSON.stringify(page)).not.toMatch(/payout|gross|cut_bps/);

    const N = 4, M = 3;
    for (let i = 0; i < N; i++) await recordPageEvent(p.id, null, 'view', 'tiktok');
    await createLink(p.id, o.id, 'profile', 'Profile page');
    clearLinkCache();
    const link = (await resolveLink(p.slug, o.slug, 'profile'))!;
    const clickIds: string[] = [];
    for (let i = 0; i < M; i++) {
      await recordPageEvent(p.id, o.id, 'cta', 'tiktok');
      const clickId = crypto.randomUUID();
      const dest = new URL((await destinationFor(link, clickId))!);
      expect(dest.searchParams.get('s1')).toBe(clickId);
      expect(dest.searchParams.get('s2')).toBe(p.slug);
      expect(dest.searchParams.get('s3')).toBe('profile');
      await logClick({ link, clickId, ip: `9.9.9.${i}`, ua: UA.chrome, referrer: 'http://localhost:3100/c/' + p.slug, country: 'US', region: '', utm: {}, src: 'tiktok' });
      clickIds.push(clickId);
    }
    const ev = (await one(`select count(*) filter (where kind='view')::int v, count(*) filter (where kind='cta')::int c from page_events where partner_id=$1 and page='profile' and source='tiktok'`, [p.id]))!;
    expect(ev).toEqual({ v: N, c: M });
    const rows = await q(`select partner_id, offer_id, source, link_id from clicks where id = any($1::uuid[])`, [clickIds]);
    expect(rows).toHaveLength(M);
    for (const r of rows) expect(r).toMatchObject({ partner_id: p.id, offer_id: o.id, source: 'tiktok', link_id: link.linkId });

    // Partners read their own source column through RLS; another partner sees nothing.
    const mine = await asPartner(p.id, (t) => t.query(`select source, count(*)::int n from clicks group by source`));
    expect(mine).toEqual([{ source: 'tiktok', n: M }]);
    const other = await makePartner();
    expect(await asPartner(other.id, (t) => t.query(`select source from clicks where partner_id=$1`, [p.id]))).toHaveLength(0);
    const socialsSelf = await asPartner(p.id, (t) => t.query(`select socials from partners`));
    expect(socialsSelf[0].socials[0].handle).toBe('osei.money');
  });

  it('Osei Poku: Instagram handle drives the header photo and social chip', async () => {
    const p = await makePartner();
    await q(`update partners set display_name='Osei Poku', socials=$2 where id=$1`, [p.id,
      JSON.stringify(normalizeSocials([{ platform: 'Instagram', handle: '@o.pfinance_', url: 'https://www.instagram.com/o.pfinance_' }]))]);
    const page = (await loadCreatorPage(p.slug))!;
    expect(page.partner.display_name).toBe('Osei Poku');
    expect(page.partner.socials[0]).toEqual({ platform: 'instagram', handle: 'o.pfinance_', url: 'https://www.instagram.com/o.pfinance_' });
    expect(page.partner.avatars[0]).toBe('https://unavatar.io/instagram/o.pfinance_?fallback=false');
    await q(`update partners set avatar_url='https://cdn.example.com/osei.jpg' where id=$1`, [p.id]);
    expect((await loadCreatorPage(p.slug))!.partner.avatars).toEqual(['https://cdn.example.com/osei.jpg', 'https://unavatar.io/instagram/o.pfinance_?fallback=false']);
    expect(avatarSources('javascript:alert(1)', [])).toEqual([]);
    expect(cleanAvatarUrl('http://insecure.example.com/a.jpg')).toBeNull();
    expect(cleanAvatarUrl('https://ok.example.com/a.jpg')).toBe('https://ok.example.com/a.jpg');
  });

  it('inactive partners have no public profile page', async () => {
    const p = await makePartner({ status: 'paused' });
    expect(await loadCreatorPage(p.slug)).toBeNull();
    expect(await loadCreatorPage('../etc')).toBeNull();
  });
});
