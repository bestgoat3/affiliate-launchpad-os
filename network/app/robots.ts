import type { MetadataRoute } from 'next';
export const dynamic = 'force-dynamic';
import { siteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [{
      userAgent: '*',
      allow: '/',
      // Private app areas and tracking redirects. Creator (/c) and bridge (/o) pages stay crawlable
      // so their noindex tag is seen and honored.
      disallow: ['/admin', '/app', '/api/', '/invite/', '/l/', '/go/', '/login/2fa'],
    }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
