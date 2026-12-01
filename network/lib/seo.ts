// Shared SEO helpers: absolute site URL, the public routes that belong in the sitemap, and JSON-LD builders.
export function siteUrl(): string {
  return (process.env.APP_URL ?? 'http://localhost:3100').replace(/\/$/, '');
}

export const GUIDES: { path: string; label: string }[] = [
  { path: '/guides/finance-affiliate-programs', label: 'Finance affiliate programs' },
  { path: '/guides/high-paying-affiliate-programs', label: 'High-paying affiliate programs' },
  { path: '/guides/business-affiliate-programs', label: 'Business affiliate programs' },
  { path: '/how-it-works', label: 'How it works' },
];

export const PUBLIC_ROUTES: { path: string; priority: number; changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly' }[] = [
  { path: '/', priority: 1, changeFrequency: 'daily' },
  { path: '/how-it-works', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/guides/finance-affiliate-programs', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/guides/high-paying-affiliate-programs', priority: 0.8, changeFrequency: 'weekly' },
  { path: '/guides/business-affiliate-programs', priority: 0.8, changeFrequency: 'weekly' },
  { path: '/apply', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/legal', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/legal/terms', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/legal/privacy', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/legal/partner-terms', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/legal/disclosures', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/legal/earnings', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/legal/ftc-guide', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/legal/cookies', priority: 0.2, changeFrequency: 'yearly' },
];

export function organizationLd(name: string, email: string) {
  const url = siteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name,
    url,
    logo: `${url}/icon-512.png`,
    email,
    description: 'A private creator affiliate network for vetted finance offers.',
  };
}

export function websiteLd(name: string) {
  return { '@context': 'https://schema.org', '@type': 'WebSite', name, url: siteUrl() };
}

export function faqLd(faq: [string, string][]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
}

export function breadcrumbLd(items: [string, string][]) {
  const url = siteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${url}${path}` })),
  };
}

export function articleLd(opts: { title: string; description: string; path: string; publisher: string; updated: string }) {
  const url = siteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: opts.title,
    description: opts.description,
    mainEntityOfPage: `${url}${opts.path}`,
    dateModified: opts.updated,
    datePublished: opts.updated,
    author: { '@type': 'Organization', name: `${opts.publisher} partnerships team` },
    publisher: { '@type': 'Organization', name: opts.publisher, logo: { '@type': 'ImageObject', url: `${url}/icon-512.png` } },
    image: `${url}/og.png`,
  };
}
