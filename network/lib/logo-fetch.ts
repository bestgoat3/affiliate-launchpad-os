// High-quality company logos, cached in Postgres and served same-origin from /api/logo/{domain}.
// Source order (best first): the site's apple-touch-icon / large <link rel=icon>, Google's favicon service at 256px,
// DuckDuckGo's icon service. Every fetch has a 5s timeout; nothing here ever blocks page rendering.
import { q, one } from './db';

export const MAX_LOGO_BYTES = 300 * 1024;
const TIMEOUT_MS = 5000;
const UA = 'Mozilla/5.0 (compatible; NoblevantLogoBot/1.0)';
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function normalizeDomain(d: string): string | null {
  const x = (d ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
  return DOMAIN.test(x) && x.length <= 120 ? x : null;
}

/** Detects the real image type from the bytes (never trusts the server's content-type). */
export function sniffImage(buf: Uint8Array): string | null {
  const b = buf;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  if (b.length >= 4 && b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x01 && b[3] === 0x00) return 'image/x-icon';
  const head = Buffer.from(b.slice(0, 512)).toString('utf8').trimStart().toLowerCase();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'image/svg+xml';
  return null;
}

export interface IconCandidate { href: string; size: number; type: string; rel: string }

/** Parse <link rel="apple-touch-icon|icon|shortcut icon" ...> tags from homepage HTML, best first. */
export function parseIconLinks(html: string, baseUrl: string): IconCandidate[] {
  const out: IconCandidate[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = (tag.match(/\brel\s*=\s*["']?([^"'>]+)["']?/i)?.[1] ?? '').toLowerCase();
    if (!/(apple-touch-icon|(^|\s)icon($|\s)|mask-icon)/.test(rel)) continue;
    const hrefRaw = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1] ?? tag.match(/\bhref\s*=\s*([^\s>]+)/i)?.[1];
    if (!hrefRaw || hrefRaw.startsWith('data:')) continue;
    let href: string;
    try { href = new URL(hrefRaw, baseUrl).toString(); } catch { continue; }
    if (!href.startsWith('https://')) continue;
    const sizes = (tag.match(/\bsizes\s*=\s*["']?([^"'>]+)["']?/i)?.[1] ?? '').toLowerCase();
    const type = (tag.match(/\btype\s*=\s*["']?([^"'>]+)["']?/i)?.[1] ?? '').toLowerCase();
    const isSvg = type.includes('svg') || /\.svg(\?|$)/i.test(href);
    let size = sizes === 'any' || isSvg ? 512 : Math.max(0, ...sizes.split(/\s+/).map((s) => Number(s.split('x')[0]) || 0));
    if (!size && rel.includes('apple-touch-icon')) size = 180; // apple-touch-icon default size
    if (rel.includes('mask-icon')) size = Math.min(size || 0, 64); // monochrome mask icons look wrong as logos
    out.push({ href, size, type, rel });
  }
  return out.sort((a, b) => b.size - a.size);
}

async function fetchBytes(url: string, fetcher: typeof fetch): Promise<{ bytes: Uint8Array; type: string } | null> {
  try {
    const r = await fetcher(url, { headers: { 'user-agent': UA, accept: 'image/*,*/*;q=0.5' }, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!r.ok) return null;
    const len = Number(r.headers.get('content-length') ?? 0);
    if (len > MAX_LOGO_BYTES) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_LOGO_BYTES) return null;
    const type = sniffImage(bytes);
    return type ? { bytes, type } : null;
  } catch { return null; }
}

/** Google returns a generic globe (~726 bytes) for unknown domains; treat tiny results as misses. */
const MIN_SERVICE_BYTES = 900;

export async function findBestLogo(domain: string, fetcher: typeof fetch = fetch): Promise<{ bytes: Uint8Array; type: string; source: string } | null> {
  // 1) The site's own icons.
  try {
    const r = await fetcher(`https://${domain}/`, { headers: { 'user-agent': UA, accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (r.ok) {
      const html = (await r.text()).slice(0, 300_000);
      const cands = parseIconLinks(html, r.url || `https://${domain}/`).filter((c) => c.size >= 120);
      for (const c of cands.slice(0, 4)) {
        const got = await fetchBytes(c.href, fetcher);
        if (got && got.type !== 'image/x-icon') return { ...got, source: c.rel.includes('apple') ? 'apple-touch-icon' : 'icon' };
      }
    }
  } catch { /* fall through */ }
  // 2) Google favicon service, 256px.
  const g = await fetchBytes(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=256`, fetcher);
  if (g && g.bytes.length >= MIN_SERVICE_BYTES) return { ...g, source: 'google' };
  // 3) DuckDuckGo.
  const d = await fetchBytes(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`, fetcher);
  if (d) return { ...d, source: 'duckduckgo' };
  return null;
}

/** Fetch and store one domain. Admin uploads are never overwritten by automatic refreshes. */
export async function refreshLogo(domain: string, opts: { force?: boolean; fetcher?: typeof fetch } = {}): Promise<string> {
  const d = normalizeDomain(domain);
  if (!d) return 'invalid';
  const cur = await one<{ source: string | null; status: string }>(`select source, status from company_logos where domain=$1`, [d]);
  if (cur?.source === 'upload' && !opts.force) return 'upload-kept';
  await q(`insert into company_logos(domain, status) values ($1,'pending') on conflict (domain) do update set attempts = company_logos.attempts + 1`, [d]);
  const best = await findBestLogo(d, opts.fetcher);
  if (!best) {
    await q(`update company_logos set status='failed', source=coalesce(source,'none'), fetched_at=now() where domain=$1 and coalesce(source,'') <> 'upload'`, [d]);
    return 'failed';
  }
  await q(`update company_logos set content=$2, content_type=$3, source=$4, status='ok', fetched_at=now() where domain=$1 and (coalesce(source,'') <> 'upload' or $5)`,
    [d, Buffer.from(best.bytes), best.type, best.source, !!opts.force]);
  return best.source;
}

export async function saveUploadedLogo(domain: string, bytes: Uint8Array): Promise<string> {
  const d = normalizeDomain(domain);
  if (!d) throw new Error('Invalid domain');
  if (bytes.length > MAX_LOGO_BYTES) throw new Error('Logo must be 300 KB or smaller');
  const type = sniffImage(bytes);
  if (!type || type === 'image/svg+xml') throw new Error('Upload a PNG, JPEG, WebP or GIF');
  await q(`insert into company_logos(domain, content, content_type, source, status, fetched_at) values ($1,$2,$3,'upload','ok',now())
    on conflict (domain) do update set content=excluded.content, content_type=excluded.content_type, source='upload', status='ok', fetched_at=now()`,
    [d, Buffer.from(bytes), type]);
  return d;
}

let warming = false;
/** Background: fetch logos for every catalog domain that has none yet (or failed >7 days ago). Concurrency 4. */
export async function warmLogos(limit = 200): Promise<number> {
  if (warming) return 0;
  warming = true;
  try {
    const rows = await q<{ domain: string }>(`select distinct lower(c.domain) domain from offer_companies c
      left join company_logos l on l.domain = lower(c.domain)
      where c.domain <> '' and (l.domain is null or (l.status <> 'ok' and coalesce(l.fetched_at, 'epoch') < now() - interval '7 days'))
      limit $1`, [limit]);
    let i = 0;
    const worker = async () => { while (i < rows.length) { const d = rows[i++].domain; await refreshLogo(d).catch(() => undefined); } };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return rows.length;
  } finally { warming = false; }
}
