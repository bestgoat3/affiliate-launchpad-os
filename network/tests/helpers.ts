import { vi } from 'vitest';

process.env.PGLITE_DIR = 'memory';
delete process.env.DATABASE_URL;
delete process.env.RESEND_API_KEY;

// next/headers & next/server `after` are request-scoped; stub them for unit tests.
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }), headers: async () => new Headers() }));

import { q, one } from '../lib/db';
import { hashPassword } from '../lib/auth';

let n = 0;
export async function makePartner(opts: { cut?: number; status?: string; demo?: boolean } = {}) {
  n++;
  const email = `p${n}-${Date.now()}@example.com`;
  const u = (await q(`insert into users(email, role, password_hash) values ($1,'partner',$2) returning id`, [email, hashPassword('password123')]))[0];
  const p = (await q(`insert into partners(user_id, slug, display_name, email, status, cut_bps, is_demo) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
    [u.id, `partner${n}x${Date.now() % 100000}`, `Partner ${n}`, email, opts.status ?? 'active', opts.cut ?? 3000, !!opts.demo]))[0];
  return p;
}
export async function offer(slug = 'business-registration') {
  return (await one(`select * from offers where slug=$1`, [slug]))!;
}
export async function makeClick(partnerId: string, offerId: string, ageSeconds = 3600) {
  const id = crypto.randomUUID();
  await q(`insert into clicks(id, partner_id, offer_id, ts, ip_hash) values ($1,$2,$3, now() - ($4 || ' seconds')::interval, 'h')`, [id, partnerId, offerId, String(ageSeconds)]);
  return id;
}

// Tests must not depend on the gitignored config/private.json: give every offer a dummy link.
await q(`update offers set destination_url = 'https://secure.example.com/pr/test-' || slug, visible = true where destination_url = '' or destination_url like 'https://secure.money.com/%'`);
// Most tests use Business Registration as a plain offer; undo the production retirement (see tests/link-safety.test.ts).
await q(`update offers set link_safe = null, redirect_to_offer_id = null, visible = true where slug = 'business-registration'`);
// Comparison mode is opt-in per test; plain redirects by default.
await q(`update offers set destination_mode = 'direct'`);

// Most tests check ledger math on rows created "now": post revenue instantly unless a test opts into next-day.
await q(`insert into settings(key, value) values ('revenue_posting', '"instant"') on conflict (key) do update set value = excluded.value`);
export async function setPosting(mode: 'instant' | 'next_day') {
  await q(`insert into settings(key, value) values ('revenue_posting', $1) on conflict (key) do update set value = excluded.value`, [JSON.stringify(mode)]);
}
