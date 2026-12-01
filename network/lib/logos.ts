// Company logos via Google's favicon service (128px). Domains come from our own catalog, never from user input.
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
export function logoUrl(domain: string | null | undefined, size = 128): string | null {
  const d = (domain ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!DOMAIN.test(d)) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=${size}`;
}
export function monogram(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? '?') + (words.length > 1 ? words[1][0] : '')).toUpperCase();
}
