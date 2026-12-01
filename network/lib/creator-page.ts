import { one, q } from './db';
import { normalizeSocials, type Social } from './socials';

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
