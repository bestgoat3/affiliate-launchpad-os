import { q, one } from './db';
import { rateLimit } from './ratelimit';
import { sha256 } from './auth';

/** Visitor glitches reported by components/GlitchReporter.tsx. Admin-only table (no app_partner grants). */
export const CLIENT_ERROR_KINDS = ['error', 'rejection', 'react', 'cls', 'lcp', 'self-healed', 'unrecovered'] as const;
/** Kinds that are recorded but never push an alert: the page fixed itself before the visitor saw anything. */
const QUIET_KINDS: ReadonlySet<string> = new Set(['self-healed']);
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];
export interface ClientErrorReport { kind: ClientErrorKind; path: string; msg: string; ua: string; ts: Date | null }

export const CLIENT_ERROR_LIMITS = { perRequest: 5, perIpPerWindow: 20, windowMs: 10 * 60_000, dedupeMinutes: 30 };

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);

/** Validates and truncates one raw report. Returns null for anything that is not a well-formed report. */
export function parseClientError(raw: unknown): ClientErrorReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const kind = r.kind as ClientErrorKind;
  if (!CLIENT_ERROR_KINDS.includes(kind)) return null;
  // Path only (no query string: it can carry tokens such as invite or reset links).
  const path = clean(r.path, 300).split(/[?#]/)[0];
  if (!path.startsWith('/')) return null;
  const msg = clean(r.msg, 500);
  if (!msg) return null;
  const n = Number(r.ts);
  const ts = Number.isFinite(n) && Math.abs(Date.now() - n) < 7 * 86400_000 ? new Date(n) : null;
  return { kind, path, msg, ua: clean(r.ua, 120), ts };
}

/** Sends one push to the owner's ntfy topic (ALERT_NTFY_TOPIC). Never throws. */
async function ntfy(title: string, body: string): Promise<boolean> {
  const topic = process.env.ALERT_NTFY_TOPIC?.trim();
  if (!topic || !/^[\w-]{1,64}$/.test(topic)) return false;
  try {
    const res = await fetch(`https://ntfy.sh/${topic}`, { method: 'POST', headers: { Title: title.slice(0, 200), Tags: 'warning' }, body: body.slice(0, 1000), signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch { return false; }
}

/**
 * Stores up to CLIENT_ERROR_LIMITS.perRequest reports from one beacon, rate-limited per IP, and alerts the owner once
 * per (path, msg) every 30 minutes. Returns how many reports were stored, or 'rate' when the IP is over its limit.
 */
export async function recordClientErrors(body: unknown, ip: string): Promise<number | 'rate'> {
  const list = (Array.isArray(body) ? body : [body]).slice(0, CLIENT_ERROR_LIMITS.perRequest).map(parseClientError).filter((r): r is ClientErrorReport => !!r);
  if (!list.length) return 0;
  const ipHash = sha256(`client-error:${ip}`).slice(0, 16);
  let stored = 0;
  for (const r of list) {
    if (!rateLimit(`client-error:${ipHash}`, CLIENT_ERROR_LIMITS.perIpPerWindow, CLIENT_ERROR_LIMITS.windowMs)) return stored || 'rate';
    if (QUIET_KINDS.has(r.kind)) {
      await q(`insert into client_errors(kind, path, msg, ua, client_ts, ip_hash) values ($1,$2,$3,$4,$5,$6)`, [r.kind, r.path, r.msg, r.ua, r.ts, ipHash]);
      stored++;
      continue;
    }
    const recent = await one(`select 1 from client_errors where path=$1 and msg=$2 and notified and created_at > now() - make_interval(mins => $3)`, [r.path, r.msg, CLIENT_ERROR_LIMITS.dedupeMinutes]);
    const row = await one<{ id: string }>(`insert into client_errors(kind, path, msg, ua, client_ts, ip_hash, notified) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [r.kind, r.path, r.msg, r.ua, r.ts, ipHash, !recent]);
    stored++;
    if (!recent && row) {
      const sent = await ntfy(`Noblevant glitch on ${r.path}`, `${r.kind}: ${r.msg}\n${r.ua}`);
      // Not sent (no topic or ntfy down): leave it un-notified so the next one can try again.
      if (!sent) await q(`update client_errors set notified=false where id=$1`, [row.id]);
    }
  }
  return stored;
}

export async function recentClientErrors(limit = 50) {
  return q<{ id: string; kind: string; path: string; msg: string; ua: string; created_at: string }>(
    `select id, kind, path, msg, ua, created_at from client_errors where dismissed_at is null and created_at > now() - interval '7 days' order by created_at desc limit $1`, [limit]);
}

export async function dismissClientErrors(id?: string): Promise<void> {
  if (id) await q(`update client_errors set dismissed_at=now() where id=$1 and dismissed_at is null`, [id]);
  else await q(`update client_errors set dismissed_at=now() where dismissed_at is null`);
}
