import type { NextRequest } from 'next/server';
import { loadCreatorPage } from '@/lib/creator-page';
import { avatarDataUri, creatorImage, fallbackImage } from '@/lib/og-image';

export const dynamic = 'force-dynamic';

/** 1200x630 share card for a creator page (/c/{slug}). Unknown or inactive creators get the brand card. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const d = await loadCreatorPage(slug.toLowerCase()).catch(() => null);
  if (!d) return fallbackImage();
  const handles = [...new Set(d.partner.socials.map((s) => s.handle).filter(Boolean))];
  return creatorImage({ name: d.partner.display_name, handles, avatar: await avatarDataUri(d.partner.id) });
}
