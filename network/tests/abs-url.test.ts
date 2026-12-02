import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { absUrl } from '@/lib/abs-url';

const req = (h: Record<string, string>) => new Request('https://0.0.0.0:3000/x', { headers: h });

describe('absUrl', () => {
  it('uses the public host, never the container address', () => {
    expect(absUrl('/go/a/b', req({ host: 'noblevant.com', 'x-forwarded-proto': 'https' })).href).toBe('https://noblevant.com/go/a/b');
    expect(absUrl('/go/a/b', req({ host: '0.0.0.0:3000', 'x-forwarded-host': 'go.noblevant.com' })).host).toBe('go.noblevant.com');
  });
  it('falls back to APP_URL when only an internal host is known', () => {
    process.env.APP_URL = 'https://noblevant.com';
    expect(absUrl('/c/x', req({ host: '0.0.0.0:3000' })).href).toBe('https://noblevant.com/c/x');
  });
  it('no route handler resolves a URL against req.url', () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') || p.endsWith('.tsx') ? [p] : []; });
    const bad = walk('app').filter((f) => /new URL\([^;]*,\s*(req|request)\.url\s*\)/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});
