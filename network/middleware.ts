import { NextResponse, type NextRequest } from 'next/server';

// 1) Link host: go.<domain>/{partner}/{offer}[/{sub}] is served by the /go redirect route
//    (short links go.<domain>/l/{code} by /l). Nothing else is reachable on the link host.
// 2) Exposes the path to server layouts (used to render onboarding without the dashboard shell).
export function middleware(req: NextRequest) {
  const host = (req.headers.get('host') ?? '').toLowerCase();
  const path = req.nextUrl.pathname;
  if (host.startsWith('go.')) {
    if (path === '/' || path === '') return NextResponse.redirect(new URL(`https://${host.slice(3)}/`, req.url), 302);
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
