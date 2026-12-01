/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      // Dev only: React's development build uses eval for error stacks; production keeps eval blocked.
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://unavatar.io https://www.google.com https://*.gstatic.com",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self'",
      "frame-ancestors 'none'",
      "form-action 'self' https://accounts.google.com",
      "base-uri 'self'",
      "object-src 'none'",
      ...((process.env.APP_URL ?? "").startsWith("https://") ? ["upgrade-insecure-requests"] : []),
    ].join('; '),
  },
];
export default {
  // Put <title>/<meta description> in <head> for every user agent (not streamed into <body>); our metadata is cheap.
  htmlLimitedBots: /.*/,
  // Separate build dirs let parallel local builds/servers coexist (NEXT_DIST_DIR=.next-xyz). Production uses .next.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Version-skew protection: when a tab from an older deploy talks to a newer server, Next hard-reloads
  // instead of failing on missing chunks / Server Actions. Set from the commit SHA at build time.
  deploymentId: process.env.NEXT_DEPLOYMENT_ID || undefined,
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  poweredByHeader: false,
  // Profile photo uploads (validated to <= 2 MB in lib/avatars.ts) go through server actions.
  experimental: { serverActions: { bodySizeLimit: '3mb' } },
  async headers() { return [{ source: '/:path*', headers: securityHeaders }]; },
};
