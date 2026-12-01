'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { q, asPartner } from '@/lib/db';
import { requirePartner } from '@/lib/auth';
import { createLink } from '@/lib/links';
import { parseDollars } from '@/lib/money';
import { clearLinkCache } from '@/lib/tracking';

export async function addSubLink(fd: FormData) {
  const { partner } = await requirePartner();
  const offerId = String(fd.get('offer_id') ?? '');
  const label = String(fd.get('label') ?? '').trim().slice(0, 60);
  if (!label) redirect('/app/links?error=label');
  // The offer must be in this partner's catalog (RLS-scoped function).
  const ok = await asPartner(partner.id, (t) => t.query(`select 1 from partner_offer_catalog() where id=$1 and link_ready`, [offerId]));
  if (!ok.length) redirect('/app/links?error=offer');
  await createLink(partner.id, offerId, label, label);
  revalidatePath('/app/links');
  redirect('/app/links?added=1');
}

export async function getMainLink(fd: FormData) {
  const { partner } = await requirePartner();
  const offerId = String(fd.get('offer_id') ?? '');
  const ok = await asPartner(partner.id, (t) => t.query(`select 1 from partner_offer_catalog() where id=$1 and link_ready`, [offerId]));
  if (ok.length) await createLink(partner.id, offerId, null, 'Main link');
  revalidatePath('/app/offers');
}

export async function deleteSubLink(fd: FormData) {
  const { partner } = await requirePartner();
  // Runs as the partner role: RLS only allows deleting their own links. Main links are kept.
  await asPartner(partner.id, (t) => t.query(`delete from links where id=$1 and sub_slug is not null`, [String(fd.get('id') ?? '')]));
  clearLinkCache();
  revalidatePath('/app/links');
}

export async function setGoal(fd: FormData) {
  const { partner } = await requirePartner();
  let cents: number | null = null;
  // An unparseable value (e.g. "2k") keeps the existing goal; an empty input clears it.
  try { cents = Math.max(0, Math.min(100_000_000, parseDollars(String(fd.get('goal') || '0')))); } catch { return; }
  await q(`update partners set goal_monthly_cents=$2 where id=$1`, [partner.id, cents || null]);
  revalidatePath('/app');
}

export async function markNotificationsRead() {
  const { partner } = await requirePartner();
  await asPartner(partner.id, (t) => t.query(`update notifications set read_at = now() where read_at is null`));
  revalidatePath('/app');
}

export async function toggleLeaderboard() {
  const { partner } = await requirePartner();
  await q(`update partners set leaderboard_opt_in = not leaderboard_opt_in where id=$1`, [partner.id]);
  revalidatePath('/app');
}

export async function saveSocials(fd: FormData) {
  const { partner } = await requirePartner();
  const { socialsFromForm } = await import('@/lib/socials');
  const { cleanAvatarUrl } = await import('@/lib/creator-page');
  await q(`update partners set socials=$2, avatar_url=$3 where id=$1`, [partner.id, JSON.stringify(socialsFromForm(fd)), cleanAvatarUrl(String(fd.get('avatar_url') ?? ''))]);
  revalidatePath('/app/links');
  revalidatePath(`/c/${partner.slug}`);
}

/** Ask for access to an offer the network hasn't approved yet. Deduped; the owner is alerted. */
export async function requestAccess(offerId: string, company?: string | null): Promise<{ ok: boolean; state: string }> {
  const { partner } = await requirePartner({ allowOnboarding: true });
  if (!/^[0-9a-f-]{36}$/.test(offerId)) return { ok: false, state: 'invalid' };
  const { requestOfferAccess } = await import('@/lib/offer-access');
  const state = await requestOfferAccess(partner.id, offerId, company ?? null);
  revalidatePath('/app/offers');
  return { ok: state === 'created' || state === 'exists', state };
}

/**
 * Click-through test for one of the partner's own links: resolves it exactly like the redirect does,
 * WITHOUT recording a click, and reports where it would send a visitor and which tracking IDs ride along.
 */
export async function testLink(code: string): Promise<{ ok: boolean; host?: string; params?: string[]; reason?: string }> {
  const { partner } = await requirePartner();
  const { resolveCode, buildDestination } = await import('@/lib/tracking');
  const { getSetting } = await import('@/lib/settings');
  const l = await resolveCode(String(code).slice(0, 40));
  if (!l || l.partnerId !== partner.id) return { ok: false, reason: 'This link was not found on your account.' };
  if (l.partnerStatus !== 'active') return { ok: false, reason: 'Your account is not active yet, so links show a holding page.' };
  if (l.offerUrl) {
    const { offerMode } = await import('@/lib/comparison');
    if ((await offerMode(l.offerId, l.offerUrl, l.mode, { allowNetwork: false })) === 'comparison') {
      const { appUrl } = await import('@/lib/settings');
      // Visitors land on the creator's branded comparison page; each provider button carries s1/s2/s3.
      return { ok: true, host: new URL(appUrl()).host, params: ['s1', 's2', 's3'] };
    }
  }
  if (!l.destination && l.upgrading) return { ok: false, reason: "This offer's link is being upgraded. Your link shows a holding page until it is ready." };
  if (!l.destination) return { ok: false, reason: 'This offer is paused right now. Your link shows a holding page until it is back.' };
  const dest = buildDestination(l.destination, await getSetting<string>('subid_template'), {
    click_id: 'test', partner_id: l.partnerId, partner_slug: l.partnerSlug, offer_slug: l.offerSlug, sub_slug: l.subSlug ?? 'main',
  });
  if (!dest) return { ok: false, reason: 'The offer link is misconfigured. The team has been notified.' };
  const u = new URL(dest);
  return { ok: true, host: u.host, params: ['s1', 's2', 's3'].filter((k) => u.searchParams.has(k)) };
}
