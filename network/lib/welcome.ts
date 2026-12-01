import fs from 'node:fs';
import path from 'node:path';
import { one, q } from './db';
import { getSetting } from './settings';

// First-week experience: the "Start here" card, the platform-tour video, the interactive tour and the soft lock.
// Progress lives in partners.onboarding (jsonb) under `xp`, written only by server actions for the signed-in partner.

export interface CreatorExperience {
  onboarding_gate: boolean;        // soft-lock the overview until the tour video or interactive tour is done
  welcome_days: number;            // how long the Start-here card stays pinned
  coaching_enabled: boolean;
  coaching_slot_minutes: number;
  coaching_notice_hours: number;
}

export const DEFAULT_CX: CreatorExperience = { onboarding_gate: true, welcome_days: 7, coaching_enabled: true, coaching_slot_minutes: 30, coaching_notice_hours: 12 };

export async function creatorExperience(): Promise<CreatorExperience> {
  const s = (await getSetting<Partial<CreatorExperience>>('creator_experience')) ?? {};
  const n = (v: unknown, d: number, lo: number, hi: number) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);
  return {
    onboarding_gate: s.onboarding_gate !== false,
    welcome_days: n(s.welcome_days, 7, 1, 60),
    coaching_enabled: s.coaching_enabled !== false,
    coaching_slot_minutes: n(s.coaching_slot_minutes, 30, 15, 120),
    coaching_notice_hours: n(s.coaching_notice_hours, 12, 1, 168),
  };
}

// ---------- video assets ----------
// Drop files at public/media/{id}.mp4 (+ {id}.vtt captions, {id}.jpg poster) and the slot picks them up.
const MEDIA_ID = /^[a-z0-9-]{1,40}$/;
export interface MediaAsset { id: string; mp4: string | null; vtt: string | null; poster: string | null }

export function mediaAsset(id: string): MediaAsset {
  const out: MediaAsset = { id, mp4: null, vtt: null, poster: null };
  if (!MEDIA_ID.test(id)) return out;
  const dir = path.join(process.cwd(), 'public', 'media');
  const has = (f: string) => { try { return fs.statSync(path.join(dir, f)).size > 0; } catch { return false; } };
  if (has(`${id}.mp4`)) out.mp4 = `/media/${id}.mp4`;
  if (has(`${id}.vtt`)) out.vtt = `/media/${id}.vtt`;
  if (has(`${id}.jpg`)) out.poster = `/media/${id}.jpg`;
  return out;
}

// ---------- first-week state ----------
export const TOUR_VIDEO = 'platform-tour';
export const RULES_VIDEO = 'rules-30s';

export const CHAPTERS = [
  { id: 'offers', title: 'Pick offers that fit your audience', href: '/app/offers' },
  { id: 'links', title: 'Copy your tracked links and QR codes', href: '/app/links' },
  { id: 'creator-page', title: 'Share your creator page', href: '/app/links#creator-page' },
  { id: 'posting', title: 'Post it: stories, reels, TikTok, YouTube', href: '/app/offers' },
  { id: 'stats', title: 'Read your stats and traffic sources', href: '/app/stats' },
  { id: 'payouts', title: 'How payouts work', href: '/app/payouts' },
] as const;

export interface WelcomeState {
  show: boolean;            // pin the Start-here card
  locked: boolean;          // soft-lock the rest of the overview
  daysLeft: number;
  videoPct: number;
  videoDone: boolean;
  tourDone: boolean;
  skipped: boolean;
  chapters: string[];       // chapter ids marked done
  coachingBooked: boolean;
}

export function computeWelcome(o: { onboarding: any; created_at: string | Date }, cx: CreatorExperience, now = new Date(), coachingBooked = false): WelcomeState {
  const ob = o.onboarding ?? {};
  const xp = ob.xp ?? {};
  const startIso = ob.completed_at ?? o.created_at;
  const start = new Date(startIso).getTime();
  const end = start + cx.welcome_days * 86400_000;
  const inWindow = now.getTime() < end;
  const daysLeft = Math.max(0, Math.ceil((end - now.getTime()) / 86400_000));
  const videoPct = Math.max(0, Math.min(100, Number(xp.videos?.[TOUR_VIDEO]?.pct ?? 0)));
  const videoDone = videoPct >= 90;
  const tourDone = !!xp.tour?.completed_at;
  const skipped = !!xp.skipped_at;
  const unlocked = videoDone || tourDone || skipped || !inWindow || !cx.onboarding_gate;
  return {
    show: inWindow && !xp.dismissed_at,
    locked: !unlocked,
    daysLeft, videoPct, videoDone, tourDone, skipped,
    chapters: Array.isArray(xp.chapters) ? xp.chapters.filter((c: unknown) => typeof c === 'string') : [],
    coachingBooked,
  };
}

export async function welcomeState(partnerId: string, now = new Date()): Promise<WelcomeState> {
  const [p, cx] = await Promise.all([
    one<{ onboarding: any; created_at: string }>(`select onboarding, created_at from partners where id=$1`, [partnerId]),
    creatorExperience(),
  ]);
  const booked = await one<{ n: number }>(`select count(*)::int n from bookings where partner_id=$1 and kind='coaching' and status='booked' and starts_at > now()`, [partnerId]).catch(() => null);
  return computeWelcome(p ?? { onboarding: {}, created_at: now }, cx, now, Number(booked?.n ?? 0) > 0);
}

/** Merge a patch into onboarding.xp for one partner (server-side only). */
export async function patchXp(partnerId: string, patch: Record<string, unknown>): Promise<void> {
  await q(`update partners set onboarding = jsonb_set(coalesce(onboarding,'{}'::jsonb), '{xp}', coalesce(onboarding->'xp','{}'::jsonb) || $2::jsonb) where id=$1`,
    [partnerId, JSON.stringify(patch)]);
}

/** Record video progress (keeps the highest percentage reached). */
export async function recordVideo(partnerId: string, videoId: string, pct: number): Promise<number> {
  if (!MEDIA_ID.test(videoId)) return 0;
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  const cur = await one<{ v: any }>(`select onboarding->'xp'->'videos'->$2 v from partners where id=$1`, [partnerId, videoId]);
  const best = Math.max(p, Number(cur?.v?.pct ?? 0));
  const entry = { pct: best, updated_at: new Date().toISOString(), ...(best >= 90 ? { watched_at: cur?.v?.watched_at ?? new Date().toISOString() } : {}) };
  await q(`update partners set onboarding = jsonb_set(jsonb_set(coalesce(onboarding,'{}'::jsonb), '{xp}', coalesce(onboarding->'xp','{}'::jsonb)), '{xp,videos}',
      coalesce(onboarding->'xp'->'videos','{}'::jsonb) || jsonb_build_object($2::text, $3::jsonb)) where id=$1`, [partnerId, videoId, JSON.stringify(entry)]);
  return best;
}

export async function markChapter(partnerId: string, chapterId: string): Promise<void> {
  if (!CHAPTERS.some((c) => c.id === chapterId)) return;
  const cur = await one<{ c: any }>(`select onboarding->'xp'->'chapters' c from partners where id=$1`, [partnerId]);
  const list: string[] = Array.isArray(cur?.c) ? cur!.c : [];
  if (!list.includes(chapterId)) await patchXp(partnerId, { chapters: [...list, chapterId] });
}
