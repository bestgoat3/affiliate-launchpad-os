import './helpers';
import { describe, it, expect } from 'vitest';
import { q, one } from '../lib/db';
import { newApplication, submitApplication, approveApplication, waitlistApplication, declineApplication, checkInvite, acceptInvite, createInvite, handleBooking } from '../lib/vetting';
import { setSetting } from '../lib/settings';

async function apply(email: string, extra: Record<string, unknown> = {}) {
  const a = await newApplication(email);
  await q(`update applications set name='Test Creator', phone=$2, country='US', answers=$3 where id=$1`, [a.id, `+1555${Math.floor(Math.random() * 1e7)}`, JSON.stringify({
    socials: [{ platform: 'tiktok', handle: '@h' + Math.random().toString(36).slice(2, 8), followers: 40000, avg_views: 6000 }],
    niche: 'personal finance and side hustle', experience: 'some', hours_per_week: 8, goal_90d: '$3,000', why: 'I teach money', content_styles: ['short-form'], ...extra,
  })]);
  return a;
}
const lastEmail = async (to: string) => one(`select * from emails where to_email=lower($1) order by created_at desc limit 1`, [to]);
const tokenFrom = (html: string) => html.match(/\/invite\/([A-Za-z0-9_-]+)/)![1];

describe('vetting pipeline', () => {
  it('apply -> auto-score -> book -> approve -> invite -> account -> no reuse', async () => {
    await setSetting('cohort_cap', 100);
    const email = `creator${Date.now()}@example.com`;
    const a = await apply(email);
    const r = await submitApplication(a.id);
    expect(r.score).toBeGreaterThan(40);
    expect((await one(`select stage from applications where id=$1`, [a.id]))!.stage).toBe('auto_scored');
    expect((await lastEmail(email))!.template).toBe('application_received');

    await handleBooking({ event: 'invitee.created', email, startTime: new Date(Date.now() + 86400000).toISOString(), appId: a.id });
    expect((await one(`select stage from applications where id=$1`, [a.id]))!.stage).toBe('call_booked');

    const res = await approveApplication(a.id, { cutBps: 2500, tier: 'Associate' });
    expect(res.invited).toBe(true);
    const mail = (await lastEmail(email))!;
    expect(mail.template).toBe('approved_invite');
    const token = tokenFrom(mail.html);
    expect((await checkInvite(token)).ok).toBe(true);

    await expect(acceptInvite(token, { email: 'someone-else@example.com', password: 'password123x', displayName: 'X' })).rejects.toThrow(/different email/);
    const acc = await acceptInvite(token, { email, password: 'password123x', displayName: 'Test Creator' });
    const p = (await one(`select * from partners where id=$1`, [acc.partnerId]))!;
    expect(p.status).toBe('onboarding');
    expect(p.cut_bps).toBe(2500);
    expect((await one(`select stage from applications where id=$1`, [a.id]))!.stage).toBe('account_setup');
    const again = await checkInvite(token);
    expect(again).toEqual({ ok: false, reason: 'used' });
    await expect(acceptInvite(token, { email, password: 'password123x', displayName: 'Again' })).rejects.toThrow(/used/);
  });

  it('no invite = no account (random token rejected)', async () => {
    expect(await checkInvite('not-a-real-token')).toEqual({ ok: false, reason: 'invalid' });
    await expect(acceptInvite('not-a-real-token', { email: 'x@example.com', password: 'password123x', displayName: 'X' })).rejects.toThrow(/invalid/);
  });

  it('expired and revoked invites are blocked', async () => {
    const email = `exp${Date.now()}@example.com`;
    await createInvite({ email, name: 'E', cutBps: 3000, tier: 'Associate' });
    const token = tokenFrom((await lastEmail(email))!.html);
    await q(`update invites set expires_at = now() - interval '1 minute' where lower(email)=lower($1)`, [email]);
    expect(await checkInvite(token)).toEqual({ ok: false, reason: 'expired' });

    const email2 = `rev${Date.now()}@example.com`;
    await createInvite({ email: email2, name: 'R', cutBps: 3000, tier: 'Associate' });
    const t2 = tokenFrom((await lastEmail(email2))!.html);
    await q(`update invites set revoked_at = now() where lower(email)=lower($1)`, [email2]);
    expect(await checkInvite(t2)).toEqual({ ok: false, reason: 'revoked' });
  });

  it('resending revokes the old invite', async () => {
    const email = `resend${Date.now()}@example.com`;
    await createInvite({ email, name: 'R', cutBps: 3000, tier: 'Associate' });
    const t1 = tokenFrom((await lastEmail(email))!.html);
    await createInvite({ email, name: 'R', cutBps: 3000, tier: 'Associate' });
    expect((await checkInvite(t1)).ok).toBe(false);
  });

  it('waitlist and decline send their own emails; decline has no reason unless given', async () => {
    const e1 = `wl${Date.now()}@example.com`;
    const a1 = await apply(e1); await submitApplication(a1.id);
    await waitlistApplication(a1.id);
    expect((await lastEmail(e1))!.template).toBe('waitlisted');
    const e2 = `dc${Date.now()}@example.com`;
    const a2 = await apply(e2); await submitApplication(a2.id);
    await declineApplication(a2.id);
    const m = (await lastEmail(e2))!;
    expect(m.template).toBe('declined');
    expect(m.html).toContain("We are not able to offer a spot right now.</td>");
  });

  it('full cohort sends approvals to the waitlist unless overridden', async () => {
    await setSetting('cohort_cap', 0);
    const e = `full${Date.now()}@example.com`;
    const a = await apply(e); await submitApplication(a.id);
    const r = await approveApplication(a.id, { cutBps: 3000, tier: 'Associate' });
    expect(r.waitlisted).toBe(true);
    const r2 = await approveApplication(a.id, { cutBps: 3000, tier: 'Associate', override: true });
    expect(r2.invited).toBe(true);
    await setSetting('cohort_cap', 10);
  });

  it('flags disposable emails and duplicates', async () => {
    const a = await apply(`x${Date.now()}@mailinator.com`);
    const r = await submitApplication(a.id);
    expect(r.flags.join(' ')).toMatch(/Disposable/);
    const dupEmail = `dup${Date.now()}@example.com`;
    const d1 = await apply(dupEmail); await submitApplication(d1.id);
    const d2 = await apply(dupEmail);
    const r2 = await submitApplication(d2.id);
    expect(r2.flags.join(' ')).toMatch(/duplicate/i);
  });
});
