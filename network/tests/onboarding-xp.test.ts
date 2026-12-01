import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { makePartner, offer } from './helpers';
import { q, one } from '../lib/db';
import { QUIZ, gradeQuiz } from '../lib/quiz';
import { computeWelcome, recordVideo, markChapter, patchXp, mediaAsset, DEFAULT_CX, welcomeState, CHAPTERS } from '../lib/welcome';
import { bookCoaching, cancelCoaching, coachingSlots, saveCoachingDraft, cleanQuestionnaire, liveCoaching, coachingForAdmin, sendCoachingReminders } from '../lib/coaching';
import { setSetting } from '../lib/settings';

const correct = QUIZ.map((x) => x.a);

describe('compliance quiz content', () => {
  it('has 5-7 scenario questions, each with a valid answer and an explanation', () => {
    expect(QUIZ.length).toBeGreaterThanOrEqual(5);
    expect(QUIZ.length).toBeLessThanOrEqual(7);
    for (const x of QUIZ) {
      expect(x.a).toBeGreaterThanOrEqual(0);
      expect(x.a).toBeLessThan(x.options.length);
      expect(x.why.length).toBeGreaterThan(20);
      expect(x.topic.length).toBeGreaterThan(2);
    }
    const topics = QUIZ.map((x) => x.topic.toLowerCase()).join(' ');
    for (const t of ['tiktok', 'instagram', 'youtube', 'claims', 'incentives', 'search']) expect(topics).toContain(t);
  });
  it('passes only when every answer is correct; never names the brand', () => {
    expect(gradeQuiz(correct)).toEqual({ correct: QUIZ.length, total: QUIZ.length, passed: true });
    const one_wrong = [...correct]; one_wrong[2] = (one_wrong[2] + 1) % QUIZ[2].options.length;
    expect(gradeQuiz(one_wrong).passed).toBe(false);
    expect(gradeQuiz([]).correct).toBe(0);
    expect(JSON.stringify(QUIZ)).not.toMatch(/noblevant/i);
  });
});

describe('first-week welcome + soft lock', () => {
  const now = new Date('2026-12-05T12:00:00Z');
  const base = { onboarding: { completed_at: '2026-12-03T12:00:00Z' }, created_at: '2026-12-01T00:00:00Z' };
  it('locks during the first week until video ≥90%, tour, or skip', () => {
    const s = computeWelcome(base, DEFAULT_CX, now);
    expect(s.show).toBe(true); expect(s.locked).toBe(true); expect(s.daysLeft).toBe(5);
    expect(computeWelcome({ ...base, onboarding: { ...base.onboarding, xp: { videos: { 'platform-tour': { pct: 89 } } } } }, DEFAULT_CX, now).locked).toBe(true);
    expect(computeWelcome({ ...base, onboarding: { ...base.onboarding, xp: { videos: { 'platform-tour': { pct: 90 } } } } }, DEFAULT_CX, now).locked).toBe(false);
    expect(computeWelcome({ ...base, onboarding: { ...base.onboarding, xp: { tour: { completed_at: 'x' } } } }, DEFAULT_CX, now).locked).toBe(false);
    expect(computeWelcome({ ...base, onboarding: { ...base.onboarding, xp: { skipped_at: 'x' } } }, DEFAULT_CX, now).locked).toBe(false);
  });
  it('auto-unlocks and hides after the window; admin can disable the gate; dismiss hides the card', () => {
    const later = new Date('2026-12-11T12:00:00Z');
    const s = computeWelcome(base, DEFAULT_CX, later);
    expect(s.show).toBe(false); expect(s.locked).toBe(false);
    expect(computeWelcome(base, { ...DEFAULT_CX, onboarding_gate: false }, now).locked).toBe(false);
    expect(computeWelcome({ ...base, onboarding: { ...base.onboarding, xp: { dismissed_at: 'x', skipped_at: 'x' } } }, DEFAULT_CX, now).show).toBe(false);
  });
  it('records video progress as the best percentage, chapters once each', async () => {
    const p = await makePartner();
    expect(await recordVideo(p.id, 'platform-tour', 40)).toBe(40);
    expect(await recordVideo(p.id, 'platform-tour', 20)).toBe(40);
    expect(await recordVideo(p.id, 'platform-tour', 95)).toBe(95);
    expect(await recordVideo(p.id, '../etc/passwd', 100)).toBe(0);
    await markChapter(p.id, 'offers'); await markChapter(p.id, 'offers'); await markChapter(p.id, 'not-a-chapter');
    const ob = (await one<{ onboarding: any }>(`select onboarding from partners where id=$1`, [p.id]))!.onboarding;
    expect(ob.xp.videos['platform-tour'].pct).toBe(95);
    expect(ob.xp.videos['platform-tour'].watched_at).toBeTruthy();
    expect(ob.xp.chapters).toEqual(['offers']);
    const st = await welcomeState(p.id);
    expect(st.videoDone).toBe(true);
    expect(st.locked).toBe(false);
    expect(CHAPTERS.length).toBeGreaterThanOrEqual(5);
  });
  it('picks up dropped video files automatically; rejects unsafe ids', () => {
    const dir = path.join(process.cwd(), 'public', 'media');
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, 'zz-test-video.mp4');
    expect(mediaAsset('zz-test-video').mp4).toBeNull();
    fs.writeFileSync(f, 'x');
    try { expect(mediaAsset('zz-test-video').mp4).toBe('/media/zz-test-video.mp4'); } finally { fs.unlinkSync(f); }
    expect(mediaAsset('../secret').mp4).toBeNull();
  });
});

describe('coaching calls', () => {
  const now = new Date(Date.now() + 2 * 86400_000);
  it('requires the questionnaire, books a slot, blocks the slot for application calls too, reschedules and cancels', async () => {
    await setSetting('creator_experience', { coaching_enabled: true, coaching_slot_minutes: 30, coaching_notice_hours: 12 });
    const p = await makePartner();
    const { slots } = await coachingSlots(now);
    expect(slots.length).toBeGreaterThan(0);
    expect((slots[0].end.getTime() - slots[0].start.getTime()) / 60000).toBe(30);
    const first = slots[0].start.toISOString();
    expect(await bookCoaching(p.id, first, {}, now)).toEqual({ ok: false, error: 'questionnaire' });
    await saveCoachingDraft(p.id, cleanQuestionnaire({ goal: 'First 10 conversions', platforms: ['TikTok', 'Nope'], blockers: 'hooks', monthly_target: '$2,000' }));
    const r = await bookCoaching(p.id, first, { tz: 'America/Chicago', note: 'hi' }, now);
    expect(r.ok).toBe(true);
    const live = (await liveCoaching(p.id))!;
    expect(live.questionnaire.platforms).toEqual(['TikTok']);
    expect(live.questionnaire.stats).toBeTruthy();
    // Same slot is no longer offered to anyone (shared calendar).
    expect((await coachingSlots(now)).slots.some((s) => s.start.toISOString() === first)).toBe(false);
    const other = await makePartner();
    await saveCoachingDraft(other.id, cleanQuestionnaire({ goal: 'grow' }));
    expect(await bookCoaching(other.id, first, {}, now)).toEqual({ ok: false, error: 'slot_taken' });
    // Reschedule keeps one live booking.
    const second = (await coachingSlots(now, live.id)).slots.find((s) => s.start.toISOString() !== first)!.start.toISOString();
    const moved = await bookCoaching(p.id, second, {}, now);
    expect(moved.ok && moved.rescheduled).toBe(true);
    expect(Number((await one(`select count(*)::int n from bookings where partner_id=$1 and status='booked'`, [p.id]))!.n)).toBe(1);
    expect((await coachingForAdmin(p.id)).length).toBeGreaterThan(0);
    expect(await cancelCoaching(p.id)).toBe(true);
    expect(await liveCoaching(p.id)).toBeNull();
    const mails = await q(`select template from emails where related_id=$1 order by created_at`, [live.id]);
    expect(mails.map((m) => m.template)).toEqual(expect.arrayContaining(['coaching_booked', 'coaching_rescheduled', 'coaching_cancelled']));
  });
  it('only active partners can book; partners cannot read bookings directly', async () => {
    const p = await makePartner({ status: 'onboarding' });
    await saveCoachingDraft(p.id, cleanQuestionnaire({ goal: 'grow' }));
    const { slots } = await coachingSlots(now);
    expect(await bookCoaching(p.id, slots[1].start.toISOString(), {}, now)).toEqual({ ok: false, error: 'not_active' });
    const { asPartner } = await import('../lib/db');
    const a = await makePartner();
    await expect(asPartner(a.id, (t) => t.query(`select questionnaire from bookings limit 1`))).rejects.toThrow(/permission denied/);
    expect(await sendCoachingReminders()).toBeGreaterThanOrEqual(0);
    await patchXp(a.id, { skipped_at: 'x' });
    expect((await offer()).id).toBeTruthy();
  });
});
