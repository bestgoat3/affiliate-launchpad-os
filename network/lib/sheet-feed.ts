import crypto from 'node:crypto';
import { q, one } from './db';
import { csvCell, nextPayoutDate, type CreatorLedger, type CreatorRow } from './backup';

// Private CSV feeds for the owner's Google Sheet ("Noblevant Creator Ledger"). The sheet pulls them with
// =IMPORTDATA("<url>") (no scripts, no connectors), so the URL itself is the credential: ?key=sheetFeedKey().
// Data comes from the stored backups (the 22:00 nightly snapshot), never from live queries on request, so the sheet
// always matches the backup email. No header rows: the sheet keeps its own header in row 1 and imports into A2.

export const SHEET_FEEDS = ['creators.csv', 'daily.csv'] as const;
export type SheetFeed = typeof SHEET_FEEDS[number];

/** The secret the feed key is derived from, or null when none is configured (feed disabled). */
function feedSecret(): string | null {
  const s = process.env.CRON_SECRET || process.env.POSTBACK_TOKEN || '';
  return s.length >= 16 ? s : null;
}

/** Feed key: first 40 hex chars of HMAC-SHA256(secret, 'noblevant-sheet-feed:v1'). Null when the feed is disabled. */
export function sheetFeedKey(): string | null {
  const s = feedSecret();
  return s ? crypto.createHmac('sha256', s).update('noblevant-sheet-feed:v1').digest('hex').slice(0, 40) : null;
}

/** Constant-time string comparison (false on any length mismatch). */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** True when `key` is the current feed key (and the feed is enabled). */
export function validSheetKey(key: string | null | undefined): boolean {
  const k = sheetFeedKey();
  return !!k && !!key && safeEqual(key, k);
}

export function sheetFeedUrl(base: string, feed: SheetFeed): string | null {
  const k = sheetFeedKey();
  return k ? `${base.replace(/\/$/, '')}/api/sheet/${feed}?key=${k}` : null;
}

// ---------- CSV ----------
/** Money cell: plain decimal with 2 places, never apostrophe-prefixed (negative amounts stay numeric). */
const money = (cents: number | null | undefined) => (Number.isFinite(Number(cents)) ? (Math.round(Number(cents)) / 100).toFixed(2) : '');
/** Count cell: a plain integer. */
const count = (n: number | null | undefined) => (Number.isFinite(Number(n)) ? String(Math.round(Number(n))) : '');
/** A row of pre-rendered cells: text goes through csvCell (formula-injection safe + RFC 4180), numbers are already safe. */
type Cell = { t: unknown } | { n: string };
const T = (v: unknown): Cell => ({ t: v });
const N = (s: string): Cell => ({ n: s });
const line = (cells: Cell[]) => cells.map((c) => ('n' in c ? c.n : csvCell(c.t))).join(',');
const toCsv = (rows: Cell[][]) => rows.map(line).join('\r\n') + (rows.length ? '\r\n' : '');

/** 'YYYY-MM-DD HH:MM' in a timezone. */
export function localStamp(iso: string, tz: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

async function demoIds(): Promise<Set<string>> {
  return new Set((await q<{ id: string }>(`select id from partners where is_demo`)).map((r) => r.id));
}

export const CREATORS_COLUMNS = ['Creator', 'Legal name', 'Email', 'Phone', 'Primary platform', 'Handles', 'Status', 'Tier', 'Joined',
  'Net today ($)', 'Net month to date ($)', 'Net last month ($)', 'Net lifetime ($)', 'Pending ($)', 'Owed approved and unpaid ($)', 'Paid to date ($)',
  'Clicks month to date', 'Clicks lifetime', 'Conversions month to date', 'Conversions lifetime', 'Earnings per click ($)', 'Next payout date', 'Last updated'] as const;

export const DAILY_COLUMNS = ['Date', 'Creator', 'Email', 'Net that day ($)', 'Net month to date ($)', 'Net lifetime ($)', 'Clicks that day',
  'Conversions that day', 'Owed ($)', 'Logged at'] as const;

/** creators.csv: one row per non-demo creator from the most recent backup (nightly or manual). Empty when there is none. */
export async function creatorsFeedCsv(): Promise<string> {
  const b = await one<{ data: CreatorLedger }>(`select data from backups order by taken_at desc, id desc limit 1`);
  if (!b?.data) return '';
  const l = b.data;
  const tz = l.report_tz || 'America/Los_Angeles';
  const demo = await demoIds();
  const updated = localStamp(l.taken_at, tz);
  const next = l.next_payout || nextPayoutDate(new Date(l.taken_at), tz);
  const rows = (l.creators ?? []).filter((c) => !demo.has(c.partner_id)).map((c: CreatorRow): Cell[] => [
    T(c.display_name), T(c.legal_name), T(c.email), T(c.phone), T(c.primary_platform), T(c.handles), T(c.status), T(c.tier), T(c.joined),
    N(money(c.net_today_cents)), N(money(c.net_mtd_cents)), N(money(c.net_last_month_cents)), N(money(c.net_lifetime_cents)),
    N(money(c.pending_cents)), N(money(c.owed_cents)), N(money(c.paid_cents)),
    N(count(c.clicks_mtd)), N(count(c.clicks_lifetime)), N(count(c.conversions_mtd)), N(count(c.conversions_lifetime)),
    N(money(c.epc_lifetime_cents ?? (c.clicks_lifetime ? Math.round(c.net_lifetime_cents / c.clicks_lifetime) : 0))),
    T(c.next_payout || next), T(updated),
  ]);
  return toCsv(rows);
}

/**
 * daily.csv: one row per non-demo creator per retained NIGHTLY backup, newest first. Backups taken before
 * `conversions_today` was stored get it recomputed the way buildCreatorLedger does: commissions (not reversed) from the
 * start of the snapshot's report-timezone day up to the snapshot instant.
 */
export async function dailyFeedCsv(): Promise<string> {
  const backups = await q<{ id: string; data: CreatorLedger }>(`select id, data from backups where period is not null order by taken_at desc, id desc`);
  if (!backups.length) return '';
  const demo = await demoIds();
  const missing = backups.filter((b) => (b.data?.creators ?? []).some((c) => c.conversions_today == null)).map((b) => b.id);
  const conv = new Map<string, number>();
  if (missing.length) {
    const rows = await q<{ bid: string; pid: string; n: number }>(`select b.id bid, l.partner_id pid, count(*)::int n
      from backups b join ledger l on l.kind = 'commission' and l.status <> 'reversed' and not l.is_demo and l.occurred_at < b.taken_at
        and l.occurred_at >= (date_trunc('day', b.taken_at at time zone coalesce(nullif(b.data->>'report_tz',''), report_tz())) at time zone coalesce(nullif(b.data->>'report_tz',''), report_tz()))
      where b.id = any($1::uuid[]) group by 1, 2`, [missing]);
    for (const r of rows) conv.set(`${r.bid}:${r.pid}`, r.n);
  }
  const out: Cell[][] = [];
  for (const b of backups) {
    const l = b.data;
    if (!l?.creators) continue;
    const logged = localStamp(l.taken_at, l.report_tz || 'America/Los_Angeles');
    for (const c of l.creators) {
      if (demo.has(c.partner_id)) continue;
      out.push([
        T(l.date), T(c.display_name), T(c.email), N(money(c.net_today_cents)), N(money(c.net_mtd_cents)), N(money(c.net_lifetime_cents)),
        N(count(c.clicks_today)), N(count(c.conversions_today ?? conv.get(`${b.id}:${c.partner_id}`) ?? 0)), N(money(c.owed_cents)), T(logged),
      ]);
    }
  }
  return toCsv(out);
}
