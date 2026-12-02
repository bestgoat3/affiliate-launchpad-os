import { one, q } from './db';
import { withLastGood } from './swr';
import { normalizeSocials, type Social } from './socials';
import { slugify } from './tracking';
import { createLink } from './links';

export interface CreatorPage {
  partner: { id: string; slug: string; display_name: string; socials: Social[]; avatars: string[] };
  offers: { id: string; slug: string; name: string; vertical: string; key_points: string[]; disclosure: string; featured: boolean }[];
}

// unavatar.io serves a public profile photo by platform + handle (fallback=false -> 404, so the monogram shows).
const UNAVATAR: Partial<Record<Social['platform'], string>> = { instagram: 'instagram', tiktok: 'tiktok', youtube: 'youtube', x: 'twitter' };

/** Photo sources in order: uploaded/stored avatar, then the creator's social photo (Instagram first). */
export function avatarSources(avatarUrl: string | null | undefined, socials: Social[]): string[] {
  const out: string[] = [];
  if (avatarUrl && /^https:\/\//.test(avatarUrl)) out.push(avatarUrl);
  else if (avatarUrl && avatarUrl.startsWith('/')) out.push(avatarUrl);
  const order: Social['platform'][] = ['instagram', 'tiktok', 'youtube', 'x'];
  for (const pl of order) {
    const s = socials.find((x) => x.platform === pl && x.handle);
    if (s && UNAVATAR[pl]) out.push(`https://unavatar.io/${UNAVATAR[pl]}/${encodeURIComponent(s.handle)}?fallback=false`);
  }
  return [...new Set(out)].slice(0, 3);
}

/** Public data for /c/{slug}. Active partners only; offers they can promote that have a live link. No payouts ever. */
export async function loadCreatorPage(slug: string): Promise<CreatorPage | null> {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  // Public page: a slow or failing database answers with the last good copy instead of an error page.
  return withLastGood(`creator:${slug}`, () => loadCreatorPageFresh(slug), 5000);
}

async function loadCreatorPageFresh(slug: string): Promise<CreatorPage | null> {
  const p = await one(`select id, slug, display_name, socials, avatar_url, offer_access from partners where slug=$1 and status='active'`, [slug]);
  if (!p) return null;
  // Only offers with a confirmed direct brand link (offer_link_safe) appear on public creator pages.
  const offers = await q(`select id, slug, name, vertical, key_points, disclosure, featured from offers o
    where visible and offer_link_ready(o) and ($1::jsonb is null or $1::jsonb ? id::text)
    order by featured desc, sort, name`, [p.offer_access ? JSON.stringify(p.offer_access) : null]);
  const socials = normalizeSocials(p.socials ?? []);
  return {
    partner: { id: p.id, slug: p.slug, display_name: p.display_name, socials, avatars: avatarSources(p.avatar_url, socials) },
    offers: offers.map((o) => ({ ...o, key_points: (o.key_points ?? []).slice(0, 3) })) as CreatorPage['offers'],
  };
}

export async function recordPageEvent(partnerId: string, offerId: string | null, kind: 'view' | 'cta', source: string, page: 'profile' | 'bridge' | 'offer' = 'profile'): Promise<void> {
  await q(`insert into page_events(partner_id, offer_id, kind, source, page) values ($1,$2,$3,$4,$5)`, [partnerId, offerId, kind, source, page]);
}

/** Only https image URLs (or our own /paths) may be stored as a profile photo. */
export function cleanAvatarUrl(v: string): string | null {
  const s = v.trim();
  if (!s) return null;
  if (s.startsWith('/') && !s.startsWith('//')) return s.slice(0, 300);
  try { const u = new URL(s); return u.protocol === 'https:' ? u.toString().slice(0, 500) : null; } catch { return null; }
}

export async function partnerOfferAccess(partnerId: string): Promise<string[] | null> {
  return (await one<{ offer_access: string[] | null }>(`select offer_access from partners where id=$1`, [partnerId]))?.offer_access ?? null;
}

/**
 * A live offer that replaces a retired offer the partner may promote (redirect_to_offer_id), for partners whose
 * offer_access lists only the retired one (their old links resolve to the replacement, see lib/tracking.ts).
 */
export async function retiredReplacement(offerSlug: string, access: string[] | null): Promise<CreatorPage['offers'][number] | null> {
  if (!access) return null;
  const o = await one(`select id, slug, name, vertical, key_points, disclosure, featured from offers o
    where slug=$1 and visible and offer_link_ready(o)
      and exists (select 1 from offers a where a.redirect_to_offer_id = o.id and $2::jsonb ? a.id::text)`, [offerSlug, JSON.stringify(access)]);
  return o ? ({ ...o, key_points: (o.key_points ?? []).slice(0, 3) } as CreatorPage['offers'][number]) : null;
}

/** Offers whose /go link the partner may use for `offerId`: itself, or a retired offer redirecting to it. */
async function linkOffer(partnerId: string, offerId: string, access: string[] | null, sub: string | null): Promise<{ id: string; slug: string } | null> {
  const rows = await q<{ id: string; slug: string }>(`select o.id, o.slug from links l join offers o on o.id = l.offer_id
    where l.partner_id=$1 and l.sub_slug is not distinct from $3 and (o.id=$2 or o.redirect_to_offer_id=$2)
    order by (o.id=$2) desc, l.created_at`, [partnerId, offerId, sub]);
  return rows.find((r) => !access || access.includes(r.id) || (r.id !== offerId && access.includes(offerId))) ?? null;
}

/**
 * Which tracked link a comparison page's "Visit site" buttons use: /go/{partner}/{offerSlug}[/{sub}]?co=...
 *  - main=true: the main link (null sub);
 *  - sub: that sub link (on this offer, or on a retired offer redirecting here, so s3 and the click row keep the sub);
 *    an unknown sub falls back to the "profile" sub link (created when missing).
 * "sub=main" from older hand-offs means the main link unless the partner really has a sub link named "main".
 * null when the partner may not promote the offer at all.
 */
export async function comparisonClickTarget(partnerId: string, offer: { id: string; slug: string }, access: string[] | null,
  want: { sub?: string | null; main?: boolean }): Promise<{ offerSlug: string; sub: string | null } | null> {
  const own = !access || access.includes(offer.id) ? { id: offer.id, slug: offer.slug }
    : (await q<{ id: string; slug: string }>(`select id, slug from offers where redirect_to_offer_id=$1 and id::text = any($2::text[]) order by slug limit 1`, [offer.id, access]))[0];
  if (!own) return null;
  let sub: string | null = want.main ? null : slugify(want.sub || 'profile') || 'profile';
  let t = await linkOffer(partnerId, offer.id, access, sub);
  if (!t && sub === 'main') { sub = null; t = await linkOffer(partnerId, offer.id, access, null); }
  if (!t && sub !== null) {
    sub = 'profile';
    t = await linkOffer(partnerId, offer.id, access, 'profile');
    if (!t) { await createLink(partnerId, own.id, 'profile', 'Profile page'); t = own; }
  }
  return { offerSlug: (t ?? own).slug, sub };
}
