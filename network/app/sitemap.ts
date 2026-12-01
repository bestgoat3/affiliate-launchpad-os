import type { MetadataRoute } from 'next';
export const dynamic = 'force-dynamic';
import { PUBLIC_ROUTES, siteUrl } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const now = new Date();
  return PUBLIC_ROUTES.map((r) => ({
    url: r.path === '/' ? `${base}/` : `${base}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
