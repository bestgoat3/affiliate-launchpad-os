import './helpers';
import { describe, it, expect } from 'vitest';
import { q, one } from '../lib/db';
import { createInvite, acceptInvite } from '../lib/vetting';
import { readStep, missing, parseCount, normalizeHandle, firstIncomplete, fromApplication, fallbackAvatar } from '../lib/creator-profile';
import { mergeProfile, inviteContext, saveInviteProfile } from '../lib/invite-onboarding';
import { sniffImage, saveAvatar, getAvatar, AVATAR_MAX_BYTES } from '../lib/avatars';
import { renderEmail } from '../lib/email';

const tokenOf = (url: string) => url.split('/invite/')[1];
const fdOf = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) (Array.isArray(v) ? v : [v]).forEach((x) => f.append(k, x)); return f; };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

describe('creator profile parsing', () => {
  it('normalizes handles, counts and steps', () => {
    expect(parseCount('12.5k')).toBe(12500);
    expect(parseCount('1,200')).toBe(1200);
    expect(parseCount('2M')).toBe(2000000);
    expect(parseCount('lots')).toBeNull();
    expect(normalizeHandle('instagram', 'https://www.instagram.com/money.maya/?hl=en')).toBe('money.maya');
    expect(normalizeHandle('tiktok', '@maya_money')).toBe('maya_money');
    const s = readStep('socials', fdOf({ instagram_handle: '@maya', instagram_followers: '40k', tiktok_handle: 'maya.tt', primary_platform: 'tiktok' }), []);
    expect(s.socials).toEqual([
      { platform: 'instagram', handle: 'maya', url: 'https://instagram.com/maya', followers: 40000, avg_views: null },
      { platform: 'tiktok', handle: 'maya.tt', url: 'https://www.tiktok.com/@maya.tt', followers: null, avg_views: null },
    ]);
    expect(s.primary_platform).toBe('tiktok');
    expect(missing('about', { legal_name: 'Maya Lee', display_name: 'Maya', phone: '555 123 4567', country: 'United States' })).toEqual(['state']);
    expect(readStep('goals', fdOf({ offer_categories: ['Banking', 'Hacked'], experience: 'x' }), ['Banking'])).toMatchObject({ offer_categories: ['Banking'], experience: '' });
    expect(fallbackAvatar([{ platform: 'instagram', handle: 'maya', url: '', followers: null, avg_views: null }])).toBe('https://unavatar.io/instagram/maya');
  });

  it('prefills from an application and never lets empty values erase answers', () => {
    const p = fromApplication({ name: 'Maya Lee', phone: '+15551234567', country: 'US', state: 'ca', answers: { niche: 'personal finance', socials: [{ platform: 'Instagram', handle: '@maya', followers: 30000 }], content_styles: ['Lives'], hours_per_week: 10, goal_90d: '$3,000' } });
    expect(p).toMatchObject({ country: 'United States', state: 'CA', niche: 'personal finance', primary_platform: 'instagram' });
    expect(missing('about', p)).toEqual([]);
    expect(missing('socials', p)).toEqual([]);
    expect(firstIncomplete(p)).toBe(3); // about, socials, audience answered -> goals (experience + categories missing)
    expect(mergeProfile(p, { niche: '', socials: [] }).niche).toBe('personal finance');
  });
});

describe('profile photos', () => {
  it('accepts real PNG/JPEG/WebP only, max 2 MB', async () => {
    expect(sniffImage(PNG)).toBe('image/png');
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]))).toBe('image/jpeg');
    expect(sniffImage(Buffer.from('RIFF0000WEBPVP8 ', 'ascii'))).toBe('image/webp');
    expect(sniffImage(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
    expect(await saveAvatar('test:svg', new File([Buffer.from('<svg/>')], 'a.png', { type: 'image/png' }))).toBe('not_image');
    expect(await saveAvatar('test:big', new File([Buffer.alloc(AVATAR_MAX_BYTES + 1)], 'a.png'))).toBe('too_big');
    expect(await saveAvatar('test:ok', new File([PNG], 'me.png'))).toBeNull();
    expect((await getAvatar('test:ok'))?.mime).toBe('image/png');
  });
});

describe('admin invite -> guided onboarding -> account', () => {
  it('sends the branded creator invite and carries every answer to the partner', async () => {
    const email = `invitee${Date.now()}@example.com`;
    const url = await createInvite({ email, name: 'Maya Lee', cutBps: 2500, tier: 'Partner', kind: 'admin' });
    const mail = await one(`select template, subject, html from emails where to_email=$1 order by created_at desc limit 1`, [email]);
    expect(mail!.template).toBe('creator_invite');
    expect(mail!.subject).toContain('Maya');
    expect(mail!.html).toContain('Start your onboarding');
    expect(mail!.html).toContain(url);

    const token = tokenOf(url);
    const ctx = await inviteContext(token);
    expect(ctx.profile.display_name).toBe('Maya Lee');
    const inv = (ctx.chk as any).invite;
    await saveInviteProfile(inv.id, { legal_name: 'Maya Lee', display_name: 'Maya Money', phone: '5551234567', country: 'United States', state: 'TX',
      socials: [{ platform: 'instagram', handle: 'mayamoney', url: 'https://instagram.com/mayamoney', followers: 42000, avg_views: 9000 }], primary_platform: 'instagram',
      niche: 'side hustles', content_styles: ['Lives'], experience: 'New to affiliate marketing', offer_categories: ['Banking'], hours_per_week: 8, goal_90d: '$2,000', photo: 'uploaded' }, 'photo');
    expect((await one(`select progress from invites where id=$1`, [inv.id]))!.progress).toMatchObject({ step: 'photo', step_name: 'Profile photo' });
    await saveAvatar(`invite:${inv.id}`, new File([PNG], 'me.png'));

    const { partnerId } = await acceptInvite(token, { email, password: 'longpassword123', displayName: 'ignored' });
    const p = await one(`select * from partners where id=$1`, [partnerId]);
    expect(p).toMatchObject({ display_name: 'Maya Money', cut_bps: 2500, tier: 'Partner', avatar_url: `/api/avatar/${partnerId}` });
    expect(p!.socials[0]).toMatchObject({ platform: 'instagram', handle: 'mayamoney', followers: 42000 });
    expect(p!.profile).toMatchObject({ legal_name: 'Maya Lee', niche: 'side hustles', state: 'TX' });
    expect(p!.onboarding.profile).toBeTruthy();
    expect(await getAvatar(`partner:${partnerId}`)).not.toBeNull();
    expect(await getAvatar(`invite:${inv.id}`)).toBeNull();
  });

  it('uses the Instagram picture when no photo was uploaded', async () => {
    const email = `noface${Date.now()}@example.com`;
    const token = tokenOf(await createInvite({ email, name: 'Sam', cutBps: 3000, tier: 'Associate', kind: 'admin' }));
    const inv = await one(`select id from invites where token_hash is not null and lower(email)=$1`, [email]);
    await saveInviteProfile(inv!.id, { socials: [{ platform: 'instagram', handle: 'sam.saves', url: 'https://instagram.com/sam.saves', followers: 1000, avg_views: null }] }, 'socials');
    const { partnerId } = await acceptInvite(token, { email, password: 'longpassword123', displayName: 'Sam' });
    expect((await one(`select avatar_url from partners where id=$1`, [partnerId]))!.avatar_url).toBe('https://unavatar.io/instagram/sam.saves');
  });

  it('renders numbered steps as an email checklist', () => {
    const html = renderEmail('Noblevant', 'Next:\n\n1. Your profile: platforms.\n2. Your login: password.');
    expect(html).toContain('<b>Your profile:</b> platforms.');
    expect((html.match(/border-radius:13px/g) ?? []).length).toBe(2);
  });
});

describe('admin "Profile & answers" record', () => {
  it('collects application, onboarding, agreement, quiz and payout status; CSV is formula-safe', async () => {
    const { creatorRecord, recordToCsv } = await import('../lib/creator-answers');
    const email = `rec${Date.now()}@example.com`;
    const app = (await q(`insert into applications(resume_token, email, name, phone, country, state, answers, score, score_reasons, flags, stage, submitted_at)
      values ($1,$2,'Rae Record','5551234567','US','NY',$3,72,$4,$5,'approved',now()) returning id`,
      [`t${Date.now()}`, email, JSON.stringify({ niche: 'credit', why: '=HYPERLINK("http://evil")', socials: [{ platform: 'TikTok', handle: '@rae', followers: 5000 }] }), JSON.stringify(['Audience 5k']), JSON.stringify(['disposable email'])]))[0];
    const token = tokenOf(await createInvite({ email, name: 'Rae Record', applicationId: app.id, cutBps: 3000, tier: 'Associate' }));
    const { partnerId } = await acceptInvite(token, { email, password: 'longpassword123', displayName: 'Rae' });
    await q(`update partners set onboarding = onboarding || $2::jsonb where id=$1`, [partnerId, JSON.stringify({
      agreement: { signed_name: 'Rae Record', signed_at: '2026-12-01T18:00:00Z', ip_hash: 'abc123', version: '2026-12' },
      quiz: { passed_at: '2026-12-01T18:05:00Z', score: 5, answers: [1, 2, 1, 1, 1] }, quiz_attempts: [{ score: 4 }, { score: 5 }],
      payout: { status: 'submitted', at: '2026-12-01T18:06:00Z' } })]);
    const r = (await creatorRecord({ partnerId }))!;
    const titles = r.sections.map((s) => s.title);
    expect(titles).toEqual(expect.arrayContaining(['Application', 'Application platforms', 'Account', 'Partner agreement (e-signature)', 'Compliance check', 'Payout and tax (hosted, no bank data stored)', 'Invite']));
    const get = (t: string, l: string) => r.sections.find((s) => s.title === t)!.fields.find((f) => f.label === l)?.value;
    expect(get('Application', 'Score')).toBe('72 / 100');
    expect(get('Application', 'Flags')).toBe('disposable email');
    expect(get('Partner agreement (e-signature)', 'IP hash')).toBe('abc123');
    expect(get('Compliance check', 'Score')).toBe('5 / 5');
    expect(get('Compliance check', 'Attempts')).toBe('2');
    expect(get('Payout and tax (hosted, no bank data stored)', 'Tax form')).toBe('not started');
    const csv = recordToCsv(r);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv.split('\n')[0]).toBe('section,field,value');
  });

  it('partners can never read application scores or flags (no grants on applications)', async () => {
    const { asPartner } = await import('../lib/db');
    const p = (await one(`select id from partners limit 1`))!;
    await expect(asPartner(p.id, (t) => t.query(`select score, flags from applications limit 1`))).rejects.toThrow(/permission denied/);
    await expect(asPartner(p.id, (t) => t.query(`select profile from invites limit 1`))).rejects.toThrow(/permission denied/);
  });
});
