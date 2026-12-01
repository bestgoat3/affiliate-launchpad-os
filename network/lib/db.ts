import fs from 'node:fs';
import path from 'node:path';

// One database interface over two drivers:
//  - DATABASE_URL set  -> node-postgres (Supabase, Neon, Railway, any Postgres)
//  - not set           -> PGlite, a real embedded Postgres stored in ./data (zero setup on a laptop)
export type Row = Record<string, any>;
export interface Q {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}

interface Driver extends Q {
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
}

const g = globalThis as unknown as { __db?: Promise<Driver> };

// DB_SLOW_MS=<n> logs any top-level query slower than n ms (performance tuning; off by default).
const SLOW_MS = Number(process.env.DB_SLOW_MS ?? 0);
async function timed<T>(sql: string, run: () => Promise<T>): Promise<T> {
  if (!SLOW_MS) return run();
  const t0 = performance.now();
  try { return await run(); } finally {
    const ms = performance.now() - t0;
    if (ms >= SLOW_MS) console.log(`[db slow] ${ms.toFixed(0)}ms ${sql.replace(/\s+/g, ' ').slice(0, 220)}`);
  }
}

async function makePglite(): Promise<Driver> {
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), 'data', 'pglite');
  const memory = dir === 'memory';
  if (!memory) fs.mkdirSync(dir, { recursive: true });
  const db = memory ? new PGlite() : new PGlite(dir);
  await db.waitReady;
  // Close cleanly on Ctrl+C / SIGTERM so the on-disk database is never left half-written.
  const close = async (sig: string) => { try { await chain; await db.close(); } catch {} process.exit(sig === 'SIGINT' ? 130 : 0); };
  if (!memory) for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => void close(sig));
  // PGlite is single-connection: serialize transactions so they never interleave.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };
  return {
    query: (sql, params = []) => serial(() => timed(sql, async () => (await db.query(sql, params as any[])).rows as any[])),
    exec: (sql) => serial(async () => { await db.exec(sql); }),
    close: async () => { await chain; await db.close(); },
    tx: (fn) => serial(() => db.transaction(async (t) => fn({ query: async (s, p = []) => (await t.query(s, p as any[])).rows as any[] }))),
  };
}

async function makePg(): Promise<Driver> {
  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10,
    ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL!) ? undefined : { rejectUnauthorized: false } });
  return {
    query: (sql, params = []) => timed(sql, async () => (await pool.query(sql, params as any[])).rows),
    exec: async (sql) => { await pool.query(sql); },
    close: () => pool.end(),
    tx: async (fn) => {
      const c = await pool.connect();
      try {
        await c.query('begin');
        const r = await fn({ query: async (s, p = []) => (await c.query(s, p as any[])).rows });
        await c.query('commit');
        return r;
      } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
    },
  };
}

async function init(): Promise<Driver> {
  const d = process.env.DATABASE_URL ? await makePg() : await makePglite();
  const schema = fs.readFileSync(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8');
  await d.exec(schema);
  const { ensureDefaults } = await import('./bootstrap');
  await ensureDefaults(d);
  return d;
}

export function db(): Promise<Driver> {
  if (!g.__db) g.__db = init().catch((e) => { g.__db = undefined; throw e; });
  return g.__db;
}

export async function q<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db()).query<T>(sql, params);
}
export async function one<T = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await q<T>(sql, params))[0] ?? null;
}
export async function tx<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  return (await db()).tx(fn);
}

/** Run reads as the partner role: RLS + column grants decide what is visible. */
export async function asPartner<T>(partnerId: string, fn: (q: Q) => Promise<T>): Promise<T> {
  return tx(async (t) => {
    await t.query(`select set_config('app.partner_id', $1, true)`, [partnerId]);
    await t.query('set local role app_partner');
    return fn(t);
  });
}

export async function closeDb(): Promise<void> {
  if (!g.__db) return;
  const d = await g.__db;
  g.__db = undefined;
  await d.close();
}
