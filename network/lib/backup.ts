import { q, one } from './db';
import { fmt } from './money';
import { brand, appUrl, getSetting } from './settings';
import { sendEmail, type EmailAttachment } from './email';
import { audit, type SessionUser } from './auth';

// Nightly backup: every creator's contact details, status and earnings in one snapshot, emailed to the owner
// (CSV + JSON attachments, JSON also between text markers so a scheduled task can parse it from Gmail) and
// stored in `backups` (last 60 nightly + last 20 manual kept). Revenue = every ledger row up to the snapshot instant,
// posted or not (an end-of-day report must show the day's earnings even under next-day posting); day / month
// boundaries in report_tz().

export const BACKUP_START = '---BACKUP-JSON---';
export const BACKUP_END = '---END---';
export const BACKUPS_KEPT = 60;
export const MANUAL_BACKUPS_KEPT = 20;
/** Send attempts per recipient per nightly backup before the job stops retrying. */
export const BACKUP_SEND_ATTEMPTS = 3;

/**
 * Phone on file: the partner's profile, else their own linked application, else an email-verified unlinked
 * application with their email. Unverified applications never count: anyone can submit /apply with any email.
 */
export const PHONE_SQL = `coalesce(nullif(p.profile->>'phone',''), (select a.phone from applications a
  where a.phone <> '' and (a.partner_id = p.id or (a.partner_id is null and lower(a.email) = lower(p.email) and a.answers ? 'email_verified_at'))
  order by (a.partner_id = p.id) desc nulls last, a.created_at desc limit 1), '')`;

// ---------- Payout timing (net 30) ----------
const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m = 1..12

/** Earnings of month M (1..12) are paid on the 30th of month M+1, or its last day when that month is shorter. */
export function payoutDateForMonth(year: number, month: number): string {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) throw new Error(`bad month ${year}-${month}`);
  const y = month === 12 ? year + 1 : year;
  const m = month === 12 ? 1 : month + 1;
  return `${y}-${pad(m)}-${pad(Math.min(30, daysIn(y, m)))}`;
}

/** Local calendar date (YYYY-MM-DD) in a timezone. */
export function localDate(d: Date, tz = 'America/Los_Angeles'): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** The next payout date on or after today: last month's earnings this month, else this month's earnings next month. */
export function nextPayoutDate(now = new Date(), tz = 'America/Los_Angeles'): string {
  const today = localDate(now, tz);
  const [y, m] = today.split('-').map(Number);
  const prev = m === 1 ? payoutDateForMonth(y - 1, 12) : payoutDateForMonth(y, m - 1);
  return today <= prev ? prev : payoutDateForMonth(y, m);
}

export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

// ---------- Ledger snapshot ----------
export interface CreatorRow {
  partner_id: string; display_name: string; legal_name: string; email: string; phone: string;
  primary_platform: string; handles: string; status: string; tier: string; cut_pct: number; joined: string;
  onboarding_step: string; last_click_at: string | null; sms_opt_in: boolean;
  net_today_cents: number; net_yesterday_cents: number; net_mtd_cents: number; net_last_month_cents: number; net_lifetime_cents: number;
  pending_cents: number; approved_cents: number; paid_cents: number; owed_cents: number;
  clicks_today: number; clicks_mtd: number; clicks_lifetime: number; conversions_mtd: number; conversions_lifetime: number;
  /** Missing from backups taken before it was added (lib/sheet-feed.ts recomputes it for those). */
  conversions_today?: number;
  epc_lifetime_cents: number; next_payout: string;
}
export interface NetworkTotals {
  creators: number; active: number;
  net_today_cents: number; net_yesterday_cents: number; net_mtd_cents: number; net_last_month_cents: number; net_lifetime_cents: number;
  pending_cents: number; approved_cents: number; paid_cents: number; owed_cents: number;
  clicks_today: number; clicks_mtd: number; clicks_lifetime: number; conversions_mtd: number; conversions_lifetime: number;
  epc_lifetime_cents: number;
  house_mtd_cents: number; house_lifetime_cents: number;
  gross_mtd_cents: number; partner_mtd_cents: number; profit_mtd_cents: number;
}
export interface CreatorLedger { version: 1; taken_at: string; date: string; report_tz: string; next_payout: string; totals: NetworkTotals; creators: CreatorRow[] }

const SUM_KEYS = ['net_today_cents', 'net_yesterday_cents', 'net_mtd_cents', 'net_last_month_cents', 'net_lifetime_cents', 'pending_cents', 'approved_cents',
  'paid_cents', 'owed_cents', 'clicks_today', 'clicks_mtd', 'clicks_lifetime', 'conversions_mtd', 'conversions_lifetime'] as const;

const platformLabel = (s: string) => ({ x: 'X', tiktok: 'TikTok', youtube: 'YouTube' } as Record<string, string>)[s] ?? (s ? s[0].toUpperCase() + s.slice(1) : '');

/**
 * One row per non-demo partner (removed partners included: they can still be owed money), plus network totals.
 * `now` fixes the reporting instant: day / month windows are taken from it and only rows (revenue and clicks) that
 * happened before it are counted, posted or not, so the 22:00 snapshot includes the day's earnings so far.
 */
export async function buildCreatorLedger(now = new Date()): Promise<CreatorLedger> {
  const tz = (await getSetting<string>('report_timezone')) || 'America/Los_Angeles';
  const W = {
    day: `(date_trunc('day', $1::timestamptz at time zone report_tz()) at time zone report_tz())`,
    yday: `((date_trunc('day', $1::timestamptz at time zone report_tz()) - interval '1 day') at time zone report_tz())`,
    tomorrow: `((date_trunc('day', $1::timestamptz at time zone report_tz()) + interval '1 day') at time zone report_tz())`,
    month: `(date_trunc('month', $1::timestamptz at time zone report_tz()) at time zone report_tz())`,
    lmonth: `((date_trunc('month', $1::timestamptz at time zone report_tz()) - interval '1 month') at time zone report_tz())`,
  };
  const live = `l.status <> 'reversed'`;
  const rows = await q(`select p.id, p.display_name, p.email, p.status, p.tier, p.cut_bps, p.created_at, p.last_click_at, p.onboarding, p.socials, p.profile, p.sms_opt_in,
      ${PHONE_SQL} phone,
      coalesce(nullif(p.profile->>'legal_name',''), (select nullif(a.name,'') from applications a where a.partner_id=p.id order by a.created_at desc limit 1), '') legal_name,
      e.*, c.*
    from partners p
    left join lateral (select
        coalesce(sum(l.net_cents) filter (where ${live} and l.occurred_at >= ${W.day} and l.occurred_at < ${W.tomorrow}),0)::int net_today,
        coalesce(sum(l.net_cents) filter (where ${live} and l.occurred_at >= ${W.yday} and l.occurred_at < ${W.day}),0)::int net_yesterday,
        coalesce(sum(l.net_cents) filter (where ${live} and l.occurred_at >= ${W.month} and l.occurred_at < ${W.tomorrow}),0)::int net_mtd,
        coalesce(sum(l.net_cents) filter (where ${live} and l.occurred_at >= ${W.lmonth} and l.occurred_at < ${W.month}),0)::int net_last_month,
        coalesce(sum(l.net_cents) filter (where ${live}),0)::int net_lifetime,
        coalesce(sum(l.net_cents) filter (where l.status='pending'),0)::int pending,
        coalesce(sum(l.net_cents) filter (where l.status='approved'),0)::int approved,
        coalesce(sum(l.net_cents) filter (where l.status='paid'),0)::int paid,
        coalesce(sum(l.net_cents) filter (where l.status='approved' and l.payout_id is null),0)::int owed,
        count(*) filter (where l.kind='commission' and ${live} and l.occurred_at >= ${W.day} and l.occurred_at < ${W.tomorrow})::int conv_today,
        count(*) filter (where l.kind='commission' and ${live} and l.occurred_at >= ${W.month} and l.occurred_at < ${W.tomorrow})::int conv_mtd,
        count(*) filter (where l.kind='commission' and ${live})::int conv_lifetime
      from ledger l where l.partner_id=p.id and not l.is_demo and l.occurred_at < $1::timestamptz) e on true
    left join lateral (select
        count(*) filter (where k.ts >= ${W.day} and k.ts < ${W.tomorrow})::int clicks_today,
        count(*) filter (where k.ts >= ${W.month} and k.ts < ${W.tomorrow})::int clicks_mtd,
        count(*)::int clicks_lifetime
      from clicks k where k.partner_id=p.id and not k.is_bot and not k.is_demo and k.ts < $1::timestamptz) c on true
    where not p.is_demo
    order by e.net_lifetime desc nulls last, p.display_name`, [now.toISOString()]);
  const next = nextPayoutDate(now, tz);
  const creators: CreatorRow[] = rows.map((r: any) => {
    const socials: any[] = Array.isArray(r.socials) ? r.socials : [];
    const ob = r.onboarding ?? {};
    const primary = r.profile?.primary_platform || ob.profile?.primary_platform || socials[0]?.platform || '';
    return {
      partner_id: r.id, display_name: r.display_name, legal_name: r.legal_name ?? '', email: r.email, phone: r.phone ?? '',
      primary_platform: platformLabel(String(primary)),
      handles: socials.filter((s) => s?.handle).map((s) => `${platformLabel(String(s.platform))}: @${String(s.handle).replace(/^@/, '')}`).join('; '),
      status: r.status, tier: r.tier, cut_pct: Number(r.cut_bps) / 100, joined: new Date(r.created_at).toISOString().slice(0, 10),
      onboarding_step: ob.completed_at ? 'complete' : String(ob.step ?? (r.status === 'onboarding' ? 'started' : 'complete')),
      last_click_at: r.last_click_at ? new Date(r.last_click_at).toISOString() : null, sms_opt_in: !!r.sms_opt_in,
      net_today_cents: r.net_today ?? 0, net_yesterday_cents: r.net_yesterday ?? 0, net_mtd_cents: r.net_mtd ?? 0, net_last_month_cents: r.net_last_month ?? 0, net_lifetime_cents: r.net_lifetime ?? 0,
      pending_cents: r.pending ?? 0, approved_cents: r.approved ?? 0, paid_cents: r.paid ?? 0, owed_cents: r.owed ?? 0,
      clicks_today: r.clicks_today ?? 0, clicks_mtd: r.clicks_mtd ?? 0, clicks_lifetime: r.clicks_lifetime ?? 0,
      conversions_mtd: r.conv_mtd ?? 0, conversions_lifetime: r.conv_lifetime ?? 0, conversions_today: r.conv_today ?? 0,
      epc_lifetime_cents: r.clicks_lifetime ? Math.round((r.net_lifetime ?? 0) / r.clicks_lifetime) : 0,
      next_payout: next,
    };
  });
  const net = await one(`select
      coalesce(sum(gross_cents) filter (where status <> 'reversed' and occurred_at >= ${W.month} and occurred_at < ${W.tomorrow}),0)::int gross,
      coalesce(sum(net_cents) filter (where status <> 'reversed' and occurred_at >= ${W.month} and occurred_at < ${W.tomorrow}),0)::int partner,
      coalesce(sum(platform_cents) filter (where status <> 'reversed' and occurred_at >= ${W.month} and occurred_at < ${W.tomorrow}),0)::int profit,
      (select coalesce(sum(gross_cents) filter (where occurred_at >= ${W.month} and occurred_at < ${W.tomorrow}),0)::int from conversions
        where partner_id is null and not is_demo and status <> 'reversed' and occurred_at < $1::timestamptz) house_mtd,
      (select coalesce(sum(gross_cents),0)::int from conversions where partner_id is null and not is_demo and status <> 'reversed' and occurred_at < $1::timestamptz) house_lifetime
    from ledger where not is_demo and occurred_at < $1::timestamptz`, [now.toISOString()]);
  const totals = Object.fromEntries(SUM_KEYS.map((k) => [k, creators.reduce((s, c) => s + c[k], 0)])) as Record<typeof SUM_KEYS[number], number>;
  const houseMtd = Number(net?.house_mtd ?? 0);
  return {
    version: 1, taken_at: now.toISOString(), date: localDate(now, tz), report_tz: tz, next_payout: next,
    totals: {
      creators: creators.length, active: creators.filter((c) => c.status === 'active').length, ...totals,
      epc_lifetime_cents: totals.clicks_lifetime ? Math.round(totals.net_lifetime_cents / totals.clicks_lifetime) : 0,
      house_mtd_cents: houseMtd, house_lifetime_cents: Number(net?.house_lifetime ?? 0),
      // Same convention as the admin overview: house revenue (owner's own traffic) counts toward gross and profit.
      gross_mtd_cents: Number(net?.gross ?? 0) + houseMtd, partner_mtd_cents: Number(net?.partner ?? 0), profit_mtd_cents: Number(net?.profit ?? 0) + houseMtd,
    },
    creators,
  };
}

// ---------- Files ----------
/** CSV cell that spreadsheets never execute: text starting with = + - @ tab or CR is prefixed with an apostrophe. */
export function csvCell(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}
const usd = (c: number) => Math.round(c) / 100;
export const toCsv = (header: string[], rows: unknown[][]) => [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

const CREATOR_COLS: [string, (c: CreatorRow) => unknown][] = [
  ['Display name', (c) => c.display_name], ['Legal name', (c) => c.legal_name], ['Email', (c) => c.email], ['Phone', (c) => c.phone],
  ['SMS opt-in', (c) => c.sms_opt_in], ['Primary platform', (c) => c.primary_platform], ['Handles', (c) => c.handles], ['Status', (c) => c.status], ['Tier', (c) => c.tier],
  ['Cut %', (c) => c.cut_pct], ['Joined', (c) => c.joined], ['Onboarding step', (c) => c.onboarding_step], ['Last click', (c) => c.last_click_at ?? ''],
  ['Net today', (c) => usd(c.net_today_cents)], ['Net yesterday', (c) => usd(c.net_yesterday_cents)], ['Net month to date', (c) => usd(c.net_mtd_cents)],
  ['Net last month', (c) => usd(c.net_last_month_cents)], ['Net lifetime', (c) => usd(c.net_lifetime_cents)], ['Pending', (c) => usd(c.pending_cents)],
  ['Approved', (c) => usd(c.approved_cents)], ['Paid', (c) => usd(c.paid_cents)], ['Owed', (c) => usd(c.owed_cents)], ['Clicks today', (c) => c.clicks_today],
  ['Clicks month to date', (c) => c.clicks_mtd], ['Clicks lifetime', (c) => c.clicks_lifetime], ['Conversions month to date', (c) => c.conversions_mtd],
  ['Conversions lifetime', (c) => c.conversions_lifetime], ['EPC lifetime', (c) => usd(c.epc_lifetime_cents)], ['Next payout', (c) => c.next_payout], ['Partner ID', (c) => c.partner_id],
];

export function creatorsCsv(l: CreatorLedger): string {
  const t = l.totals;
  const totalRow = CREATOR_COLS.map(([h]) => {
    const map: Record<string, unknown> = { 'Display name': 'NETWORK TOTAL', 'Status': `${t.active} active of ${t.creators}`, 'Net today': usd(t.net_today_cents), 'Net yesterday': usd(t.net_yesterday_cents),
      'Net month to date': usd(t.net_mtd_cents), 'Net last month': usd(t.net_last_month_cents), 'Net lifetime': usd(t.net_lifetime_cents), Pending: usd(t.pending_cents),
      Approved: usd(t.approved_cents), Paid: usd(t.paid_cents), Owed: usd(t.owed_cents), 'Clicks today': t.clicks_today, 'Clicks month to date': t.clicks_mtd,
      'Clicks lifetime': t.clicks_lifetime, 'Conversions month to date': t.conversions_mtd, 'Conversions lifetime': t.conversions_lifetime,
      'EPC lifetime': usd(t.epc_lifetime_cents), 'Next payout': l.next_payout };
    return map[h] ?? '';
  });
  return toCsv(CREATOR_COLS.map(([h]) => h), [...l.creators.map((c) => CREATOR_COLS.map(([, f]) => f(c))), totalRow]);
}

export function totalsLines(l: CreatorLedger): [string, string][] {
  const t = l.totals;
  return [
    ['Creators', `${t.creators} (${t.active} active)`], ['Creator net today', fmt(t.net_today_cents)], ['Creator net yesterday', fmt(t.net_yesterday_cents)],
    ['Creator net this month', fmt(t.net_mtd_cents)], ['Creator net last month', fmt(t.net_last_month_cents)], ['Creator net lifetime', fmt(t.net_lifetime_cents)],
    ['Pending', fmt(t.pending_cents)], ['Owed to creators', fmt(t.owed_cents)], ['Paid to date', fmt(t.paid_cents)],
    ['Clicks today', String(t.clicks_today)], ['Clicks this month', String(t.clicks_mtd)], ['Conversions this month', String(t.conversions_mtd)],
    ['Gross this month', fmt(t.gross_mtd_cents)], ['Profit this month', fmt(t.profit_mtd_cents)], ['House revenue this month', fmt(t.house_mtd_cents)],
    ['House revenue lifetime', fmt(t.house_lifetime_cents)], ['Next payout', fmtDate(l.next_payout)],
  ];
}

export function totalsCsv(l: CreatorLedger): string {
  const t = l.totals as unknown as Record<string, number>;
  return toCsv(['metric', 'value'], [['date', l.date], ['taken_at', l.taken_at], ['report_tz', l.report_tz], ['next_payout', l.next_payout],
    ...Object.entries(t).map(([k, v]) => k.endsWith('_cents') ? [k.replace(/_cents$/, '_usd'), usd(v)] : [k, v])]);
}

export function backupFiles(l: CreatorLedger): EmailAttachment[] {
  return [
    { filename: 'creators.csv', content: creatorsCsv(l), contentType: 'text/csv' },
    { filename: 'totals.csv', content: totalsCsv(l), contentType: 'text/csv' },
    { filename: 'backup.json', content: JSON.stringify(l, null, 2), contentType: 'application/json' },
  ];
}

/** Plain-text body: readable summary, then the JSON between markers (one line, so any mail client keeps it intact). */
export function backupText(brandName: string, l: CreatorLedger): string {
  return [`${brandName} nightly backup — ${l.date}`, '', ...totalsLines(l).map(([k, v]) => `${k}: ${v}`), '', BACKUP_START, JSON.stringify(l), BACKUP_END, ''].join('\n');
}

/** Pull the backup back out of an email's text (Gmail, a scheduled task, ...). Returns null when the markers are missing or broken. */
export function extractBackupJson(text: string): CreatorLedger | null {
  const a = text.indexOf(BACKUP_START);
  const b = a < 0 ? -1 : text.indexOf(BACKUP_END, a + BACKUP_START.length);
  if (a < 0 || b < 0) return null;
  try { return JSON.parse(text.slice(a + BACKUP_START.length, b).trim()); } catch { return null; }
}

// ---------- Store + send ----------
/** Store a snapshot. Nightly backups pass their period: storing the same period twice returns the first row. */
export async function storeBackup(l: CreatorLedger, period: string | null = null): Promise<string> {
  const row = (await q<{ id: string }>(`insert into backups(taken_at, data, period) values ($1,$2,$3) on conflict (period) where period is not null do nothing returning id`,
    [l.taken_at, JSON.stringify(l), period]))[0] ?? await one<{ id: string }>(`select id from backups where period=$1`, [period]);
  // Nightly and manual backups are pruned separately, so repeated manual runs never push out the nightly history.
  await q(`delete from backups where period is not null and id not in (select id from backups where period is not null order by taken_at desc, id desc limit ${BACKUPS_KEPT})`);
  await q(`delete from backups where period is null and id not in (select id from backups where period is null order by taken_at desc, id desc limit ${MANUAL_BACKUPS_KEPT})`);
  return row!.id;
}

async function backupRecipients(): Promise<string[]> {
  const owners = await q<{ email: string }>(`select email from users where role='owner' order by created_at`);
  const list = owners.length ? owners : await q<{ email: string }>(`select email from users where role='admin' order by created_at`);
  return list.map((o) => o.email);
}

export interface BackupResult {
  backup_id: string; creators: number; recipients: number;
  /** Recipients the email provider accepted the backup for. */
  emailed: number;
  undelivered: { to: string; status: string; error: string | null }[];
  /** False when no owner received the backup by email (it is still stored). */
  ok: boolean; problem?: string;
}

/** Thrown when a send failed but a retry may succeed: the scheduler releases the claim and tries again next minute. */
export class BackupRetryError extends Error {}

/**
 * Build, store and email the backup. Used by the 22:00 job (with `period`) and the admin "Send backup now" button.
 * Nightly runs are idempotent per period: a retry reuses the stored snapshot and only emails recipients that have not
 * been sent it yet (at most BACKUP_SEND_ATTEMPTS tries each). Every run, success or failure, is written to the audit log.
 */
export async function runBackup(now = new Date(), opts: { period?: string; actor?: SessionUser | null } = {}): Promise<BackupResult> {
  const period = opts.period ?? null;
  const action = period ? 'backup.nightly' : 'backup.send_now';
  let backupId = '';
  try {
    const existing = period ? await one<{ id: string; data: CreatorLedger }>(`select id, data from backups where period=$1`, [period]) : null;
    const l = existing?.data ?? await buildCreatorLedger(now);
    backupId = existing?.id ?? await storeBackup(l, period);
    const b = await brand();
    const to = await backupRecipients();
    const summary = totalsLines(l).map(([k, v]) => `${k}: ${v}`).join('\n');
    const text = backupText(b.name, l);
    const takenAt = new Date(l.taken_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: l.report_tz });
    // The emails log keeps the summary only: the full snapshot lives in `backups` (with its retention), not in every email row.
    const storedText = `${b.name} nightly backup — ${l.date}\n\n${summary}\n\nFull snapshot: Admin → Backup (backup ${backupId}).\n`;
    const undelivered: BackupResult['undelivered'] = [];
    let emailed = 0, retry = false;
    for (const email of to) {
      const prior = period ? await q<{ status: string; error: string | null }>(`select status, error from emails where template='nightly_backup' and related_id=$1 and lower(to_email)=lower($2) order by created_at`, [backupId, email]) : [];
      const done = prior.find((e) => e.status === 'sent') ?? prior.find((e) => e.status !== 'failed');
      let status: string, error: string | null;
      if (done) ({ status, error } = done); // sent, logged, or interrupted mid-send ('queued'): never send twice
      else if (prior.length >= BACKUP_SEND_ATTEMPTS) ({ status, error } = prior[prior.length - 1]);
      else {
        const emailId = await sendEmail('nightly_backup', email, { date: l.date, taken_at: takenAt, summary, tz: l.report_tz, admin_url: `${appUrl()}/admin/backup` }, backupId,
          { attachments: backupFiles(l), text, appendix: `${BACKUP_START}\n${JSON.stringify(l)}\n${BACKUP_END}`, redactStored: { text: storedText } });
        const e = await one<{ status: string; error: string | null }>(`select status, error from emails where id=$1`, [emailId]);
        status = e?.status ?? 'failed'; error = e?.error ?? null;
        if (status === 'failed' && period && prior.length + 1 < BACKUP_SEND_ATTEMPTS) retry = true;
      }
      if (status === 'sent') emailed++;
      else undelivered.push({ to: email, status, error: status === 'logged' ? 'email is not configured (RESEND_API_KEY missing): logged, not sent' : error });
    }
    const problem = !to.length ? 'no owner or admin account to email the backup to'
      : undelivered.length ? `backup stored but not emailed to ${undelivered.map((u) => `${u.to} (${u.status})`).join(', ')}` : undefined;
    const out: BackupResult = { backup_id: backupId, creators: l.creators.length, recipients: to.length, emailed, undelivered, ok: !problem, ...(problem ? { problem } : {}) };
    await audit(opts.actor ?? null, action, backupId, { period, ...out, retry });
    if (retry) throw new BackupRetryError(`${problem}; retrying`);
    return out;
  } catch (e: any) {
    if (!(e instanceof BackupRetryError)) await audit(opts.actor ?? null, action, backupId, { period, ok: false, error: String(e?.message ?? e).slice(0, 500) }).catch(() => {});
    throw e;
  }
}
