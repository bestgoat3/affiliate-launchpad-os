import { NextResponse, type NextRequest } from 'next/server';
// Exposes the path to server layouts (used to render onboarding without the dashboard shell).
export function middleware(req: NextRequest) {
  const h = new Headers(req.headers);
  h.set('x-pathname', req.nextUrl.pathname);
  return NextResponse.next({ request: { headers: h } });
}
export const config = { matcher: ['/app/:path*', '/admin/:path*'] };
