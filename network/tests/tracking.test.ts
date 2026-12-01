import './helpers';
import { describe, it, expect } from 'vitest';
import { buildDestination, parseUA, isBot, resolveLink, logClick, destinationFor, clearLinkCache, sourceFrom } from '../lib/tracking';
import { makePartner, offer } from './helpers';
import { q, one } from '../lib/db';

describe('redirect destination', () => {
  const tpl = 'sub1={click_id}&sub2={partner_slug}&sub3={sub_slug}';
  it('appends sub-IDs to the stored offer URL', () => {
    const d = buildDestination('https://secure.example.com/pr/abc123', tpl, { click_id: 'c-1', partner_slug: 'maya', sub_slug: 'tiktok-bio' })!;
    const u = new URL(d);
    expect(u.host).toBe('secure.example.com');
    expect(u.pathname).toBe('/pr/abc123');
    expect(u.searchParams.get('sub1')).toBe('c-1');
    expect(u.searchParams.get('sub2')).toBe('maya');
    expect(u.searchParams.get('sub3')).toBe('tiktok-bio');
  });
  it('cannot be turned into an open redirect by values', () => {
    const d = buildDestination('https://secure.example.com/pr/abc', tpl, { click_id: '&url=https://evil.com', partner_slug: '//evil.com', sub_slug: 'x' })!;
    expect(new URL(d).host).toBe('secure.example.com');
    expect(new URL(d).searchParams.get('url')).toBeNull();
  });
  it('rejects non-http stored URLs', () => {
    expect(buildDestination('javascript:alert(1)', tpl, {})).toBeNull();
    expect(buildDestination('', tpl, {})).toBeNull();
  });
  it('keeps existing query params on the stored URL', () => {
    const d = buildDestination('https://a.example.com/x?aff=9', 'sub1={click_id}', { click_id: 'z' })!;
    expect(new URL(d).searchParams.get('aff')).toBe('9');
  });
  it('parses user agents and bots', () => {
    expect(parseUA('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Instagram 300')).toMatchObject({ device: 'mobile', os: 'iOS', browser: 'Instagram' });
    expect(isBot('Googlebot/2.1')).toBe(true);
    expect(isBot('')).toBe(true);
    expect(isBot('Mozilla/5.0 (Windows NT 10.0) Chrome/120')).toBe(false);
    expect(sourceFrom('https://www.tiktok.com/', undefined, 'Chrome')).toBe('tiktok');
  });
});

describe('click logging', () => {
  it('resolves a partner link, logs the click, and refuses paused partners', async () => {
    const p = await makePartner();
    const o = await offer();
    await q(`update offers set destination_url='https://secure.example.com/pr/test' where id=$1`, [o.id]);
    clearLinkCache();
    const link = (await resolveLink(p.slug, o.slug, null))!;
    expect(link.partnerId).toBe(p.id);
    const clickId = crypto.randomUUID();
    const dest = (await destinationFor(link, clickId))!;
    expect(new URL(dest).searchParams.get('sub1')).toBe(clickId);
    await logClick({ link, clickId, ip: '1.2.3.4', ua: 'Mozilla/5.0 (iPhone) Safari', referrer: 'https://www.tiktok.com/', country: 'US', region: 'CA', utm: {} });
    const c = (await one(`select * from clicks where id=$1`, [clickId]))!;
    expect(c).toMatchObject({ partner_id: p.id, device: 'mobile', country: 'US', is_unique: true, is_bot: false });
    expect(c.ip_hash).not.toContain('1.2.3.4');
    await q(`update partners set status='paused' where id=$1`, [p.id]);
    clearLinkCache();
    expect(await destinationFor((await resolveLink(p.slug, o.slug, null))!, 'x')).toBeNull();
  });
  it('unknown sub-links do not resolve', async () => {
    const p = await makePartner();
    clearLinkCache();
    expect(await resolveLink(p.slug, 'business-registration', 'nope')).toBeNull();
    expect(await resolveLink('nobody', 'business-registration', null)).toBeNull();
  });
});
