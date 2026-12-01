import { brand } from '@/lib/settings';
// Favicon monogram generated from the brand name (no owner identity, no hardcoded letter).
export async function GET() {
  const b = await brand();
  const ch = (b.name.trim()[0] ?? 'B').toUpperCase().replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#0E0B1A"/><text x="32" y="44" text-anchor="middle" font-family="Geist, Inter, system-ui, sans-serif" font-size="34" font-weight="600" fill="#F7F5F2">${ch}</text><circle cx="47" cy="17" r="4" fill="#C9B8FF"/></svg>`;
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=300' } });
}
