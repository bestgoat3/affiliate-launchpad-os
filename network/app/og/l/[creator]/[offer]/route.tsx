import type { NextRequest } from 'next/server';
import { one } from '@/lib/db';
import { resolveLink } from '@/lib/tracking';
import { avatarDataUri, fallbackImage, linkImage, offerLogos } from '@/lib/og-image';

export const dynamic = 'force-dynamic';

/** 1200x630 share card for a tracked link go.{domain}/{creator}/{offer}. No click is recorded here. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ creator: string; offer: string }> }) {
  const { creator, offer } = await ctx.params;
  const ok = /^[a-z0-9-]{1,80}$/i.test(creator) && /^[a-z0-9-]{1,80}$/i.test(offer);
  const link = ok ? await resolveLink(creator.toLowerCase(), offer.toLowerCase(), null).catch(() => null) : null;
  if (!link || link.partnerStatus === 'removed' || link.partnerStatus === 'paused' || (!link.offerUrl && !link.destination)) return fallbackImage();
  const r = await one<{ name: string; display_name: string }>(
    `select o.name, p.display_name from offers o, partners p where o.id=$1 and p.id=$2`, [link.offerId, link.partnerId]);
  if (!r) return fallbackImage();
  const [logos, avatar] = await Promise.all([offerLogos(link.offerId), avatarDataUri(link.partnerId)]);
  return linkImage({ offer: r.name, creator: r.display_name, logos, avatar });
}
