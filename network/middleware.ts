import { NextResponse, type NextRequest } from 'next/server';

// 1) Link host: go.<domain>/{partner}/{offer}[/{sub}] is served by the /go redirect route
//    (short links go.<domain>/l/{code} by /l). Nothing else is reachable on the link host.
// 2) Exposes the path to server layouts (used to render onboarding without the dashboard shell).
//    The link host is any host starting with "go.", plus the host named by env LINK_HOST or LINK_BASE
//    (middleware cannot read the database, so the admin "Link host" value must be mirrored in env).
function envHost(v: string | undefined, rootOnly = false): string {
  const s = (v ?? '').trim().toLowerCase();
  if (!s) return '';
  try {
    const u = new URL(/^https?:\/\//.test(s) ? s : `https://${s}`);
    // A LINK_BASE with a path (e.g. https://app.example.com/go) lives on the app host; never treat that host as link-only.
    if (rootOnly && u.pathname.replace(/\/+$/, '') !== '') return '';
    return u.host;
  } catch { return ''; }
}
const LINK_HOSTS = new Set([envHost(process.env.LINK_HOST), envHost(process.env.LINK_BASE, true)].filter(Boolean));
const APP_HOST = envHost(process.env.APP_URL);
const APP_ORIGIN = APP_HOST ? (/^http:\/\//i.test((process.env.APP_URL ?? '').trim()) ? 'http' : 'https') + `://${APP_HOST}/` : null;

export function middleware(req: NextRequest) {
  const host = (req.headers.get('host') ?? '').toLowerCase();
  const path = req.nextUrl.pathname;
  // www.<domain> -> apex, same path and query (permanent; for when www is pointed at this app).
  if (host.startsWith('www.') && host.length > 4) {
    return NextResponse.redirect(new URL(`${path}${req.nextUrl.search}`, `https://${host.slice(4)}`), 308);
  }
  const isLinkHost = host.startsWith('go.') || (LINK_HOSTS.has(host) && host !== APP_HOST);
  if (isLinkHost) {
    const home = host.startsWith('go.') ? `https://${host.slice(3)}/` : APP_ORIGIN;
    if (path === '/' || path === '') return home ? NextResponse.redirect(new URL(home, req.url), 302) : NextResponse.next();
    if (path.startsWith('/go/') || path.startsWith('/l/')) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = `/go${path}`;
    return NextResponse.rewrite(url);
  }
  if (path.startsWith('/app') || path.startsWith('/admin')) {
    const h = new Headers(req.headers);
    h.set('x-pathname', path);
    return NextResponse.next({ request: { headers: h } });
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/|favicon|brand/|.*\\.(?:svg|png|jpg|ico|css|js|woff2?)$).*)'] };
