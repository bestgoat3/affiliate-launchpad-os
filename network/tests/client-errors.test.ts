import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

process.env.PGLITE_DIR = 'memory';
delete process.env.DATABASE_URL;

import { q, one, asPartner } from '../lib/db';
import { recordClientErrors, parseClientError, recentClientErrors, dismissClientErrors, CLIENT_ERROR_LIMITS } from '../lib/client-errors';
import { POST } from '../app/api/client-error/route';
import { NextRequest } from 'next/server';

const rep = (over: Record<string, unknown> = {}) => ({ kind: 'error', path: '/apply', msg: 'TypeError: x is undefined', ua: 'iPhone OS 18_1 Version/18.1', ts: Date.now(), ...over });
let ipN = 0;
const freshIp = () => `198.51.100.${++ipN}`;
const ntfyCalls = () => fetchMock.mock.calls.filter(([u]) => String(u).startsWith('https://ntfy.sh/'));
const fetchMock = vi.fn(async (..._args: unknown[]) => new Response('ok', { status: 200 }));

describe('visitor glitch reports (/api/client-error)', () => {
  beforeEach(async () => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockClear();
    process.env.ALERT_NTFY_TOPIC = 'noblevant-test-topic';
    await q(`delete from client_errors`);
  });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.ALERT_NTFY_TOPIC; });

  it('validates and truncates: bad kinds, paths and empty messages are dropped; query strings are stripped', () => {
    expect(parseClientError(rep({ kind: 'nope' }))).toBeNull();
    expect(parseClientError(rep({ path: 'https://evil.example/x' }))).toBeNull();
    expect(parseClientError(rep({ msg: '   ' }))).toBeNull();
    expect(parseClientError('string')).toBeNull();
    const r = parseClientError(rep({ path: '/login/reset?token=secret#x', msg: 'm'.repeat(2000), ua: 'u'.repeat(500), ts: 'soon' }))!;
    expect(r.path).toBe('/login/reset');
    expect(r.msg).toHaveLength(500);
    expect(r.ua).toHaveLength(120);
    expect(r.ts).toBeNull();
  });

  it('stores at most 5 per beacon and rate-limits per IP', async () => {
    const ip = freshIp();
    expect(await recordClientErrors(Array.from({ length: 9 }, (_, i) => rep({ msg: `boom ${i}` })), ip)).toBe(5);
    for (let i = 0; i < 3; i++) await recordClientErrors(Array.from({ length: 5 }, (_, j) => rep({ msg: `again ${i}-${j}` })), ip);
    // 5 + 15 = 20 = the per-IP window limit; the next one is refused and nothing more is stored.
    expect(CLIENT_ERROR_LIMITS.perIpPerWindow).toBe(20);
    expect(await recordClientErrors(rep({ msg: 'one too many' }), ip)).toBe('rate');
    expect((await one(`select count(*)::int n from client_errors`))!.n).toBe(20);
    // Another visitor is not affected.
    expect(await recordClientErrors(rep({ msg: 'other visitor' }), freshIp())).toBe(1);
  });

  it('alerts the owner via ntfy once per (path, msg) per 30 minutes', async () => {
    await recordClientErrors(rep(), freshIp());
    await recordClientErrors(rep(), freshIp());
    await recordClientErrors(rep(), freshIp());
    expect(ntfyCalls()).toHaveLength(1);
    const [url, init] = ntfyCalls()[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://ntfy.sh/noblevant-test-topic');
    expect((init.headers as Record<string, string>).Title).toBe('Noblevant glitch on /apply');
    // A different message or page alerts again; all reports are stored.
    await recordClientErrors(rep({ msg: 'other' }), freshIp());
    await recordClientErrors(rep({ path: '/login' }), freshIp());
    expect(ntfyCalls()).toHaveLength(3);
    expect((await one(`select count(*)::int n from client_errors`))!.n).toBe(5);
    // 31 minutes later the same glitch alerts again.
    await q(`update client_errors set created_at = now() - interval '31 minutes'`);
    await recordClientErrors(rep(), freshIp());
    expect(ntfyCalls()).toHaveLength(4);
  });

  it('self-healed events are recorded but never alert; unrecovered ones do', async () => {
    await recordClientErrors(rep({ kind: 'self-healed', msg: 'retry: Error: x' }), freshIp());
    expect(ntfyCalls()).toHaveLength(0);
    await recordClientErrors(rep({ kind: 'unrecovered', msg: 'Error: x' }), freshIp());
    expect(ntfyCalls()).toHaveLength(1);
    expect((await recentClientErrors()).map((r) => r.kind).sort()).toEqual(['self-healed', 'unrecovered']);
  });

  it('without a topic nothing is sent, and the report stays eligible to alert later', async () => {
    delete process.env.ALERT_NTFY_TOPIC;
    await recordClientErrors(rep(), freshIp());
    expect(ntfyCalls()).toHaveLength(0);
    process.env.ALERT_NTFY_TOPIC = 'noblevant-test-topic';
    await recordClientErrors(rep(), freshIp());
    expect(ntfyCalls()).toHaveLength(1);
  });

  it('dismiss hides from the admin card', async () => {
    await recordClientErrors([rep({ msg: 'a' }), rep({ msg: 'b' })], freshIp());
    const [first] = await recentClientErrors();
    await dismissClientErrors(first.id);
    expect(await recentClientErrors()).toHaveLength(1);
    await dismissClientErrors();
    expect(await recentClientErrors()).toHaveLength(0);
  });

  it('partners cannot read or write the table', async () => {
    await recordClientErrors(rep(), freshIp());
    const u = (await q(`insert into users(email, role) values ($1,'partner') returning id`, [`ce${Date.now()}@example.com`]))[0];
    const p = (await q(`insert into partners(user_id, slug, display_name, email, status) values ($1,$2,'CE Test',$3,'active') returning id`, [u.id, `ce${Date.now() % 100000}`, `ce${Date.now()}@example.com`]))[0];
    await expect(asPartner(p.id, (t) => t.query(`select * from client_errors`))).rejects.toThrow(/permission denied/);
    await expect(asPartner(p.id, (t) => t.query(`insert into client_errors(kind, path, msg) values ('error','/x','y')`))).rejects.toThrow(/permission denied/);
  });

  it('route: stores a beacon (text/plain JSON), rejects junk and cross-origin posts', async () => {
    const post = (body: string, headers: Record<string, string> = {}) => POST(new NextRequest('http://localhost:3100/api/client-error', { method: 'POST', body, headers: { 'content-type': 'text/plain;charset=UTF-8', 'x-forwarded-for': freshIp(), ...headers } }));
    expect((await post(JSON.stringify([rep({ msg: 'from route' })]))).status).toBe(204);
    expect((await one(`select count(*)::int n from client_errors where msg='from route'`))!.n).toBe(1);
    expect((await post('not json')).status).toBe(400);
    expect((await post('x'.repeat(9000))).status).toBe(400);
    expect((await post(JSON.stringify(rep()), { origin: 'https://evil.example' })).status).toBe(403);
  });
});
