import type { NextRequest } from 'next/server';

/**
 * Absolute URL for a redirect from a route handler. Never resolve against req.url: behind the hosting proxy that is
 * the container's internal address (https://0.0.0.0:3000/...), which browsers refuse to open. Uses the public host the
 * visitor actually requested (x-forwarded-host / host), falling back to APP_URL.
 */
export function absUrl(path: string, req: NextRequest | Request): URL {
  const h = req.headers;
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? '').split(',')[0].trim().toLowerCase();
  const internal = !host || /^(0\.0\.0\.0|127\.0\.0\.1|localhost|\[::\]|::)(:\d+)?$/.test(host) || /\.railway\.internal(:\d+)?$/.test(host);
  const app = (process.env.APP_URL ?? '').replace(/\/$/, '');
  if (internal) return new URL(path, app || 'http://localhost:3100');
  const proto = (h.get('x-forwarded-proto') ?? '').split(',')[0].trim() || (app.startsWith('http://') && app.includes(host) ? 'http' : 'https');
  return new URL(path, `${proto}://${host}`);
}
