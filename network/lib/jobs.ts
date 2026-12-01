import { getBookingSettings, manageUrl } from './booking/service';
import { fmtInTz } from './booking/tz';
import { notifyPostedConversions } from './notify';
import { q, one } from './db';
import { sendEmail, alertOwner } from './email';
import { appUrl, getSetting } from './settings';
import { fmt } from './money';
import { ingestConversion, upsertNetworkAmount, type ConvStatus } from './ledger';
import { parseDollars } from './money';
import { syncAbmDay, type AbmRow } from './abm-sync';

async function once(table: 'applications' | 'invites', id: string, key: string, current: string[]): Promise<boolean> {
  if (current.includes(key)) return false;
  const col = table === 'applications' ? 'nudges_sent' : 'reminders_sent';
  await q(`update ${table} set ${col} = ${col} || $2::jsonb where id=$1`, [id, JSON.stringify([key])]);
  return true;
}

/** Runs every hour from cron. Every step is idempotent (sent markers stored on the row). */
export async function runHourly(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  // Revenue posts next day: announce conversions whose revenue just posted.
  out.conversions_notified = await notifyPostedConversions();
  out.abm_stale_alert = await abmStaleAlert();
  // Old "Test postback" pings saved as failed jobs: remove them so they never count as failures.
  out.test_pings_removed = await (await import('./adminpolish-jobs')).cleanupTestPostbacks().catch(() => 0);
  // Comparison-page detection for offers never checked or whose link just changed (the daily job re-checks all).
  out.offer_pages_checked = await (await import('./comparison')).refreshMissingLp().catch(() => 0);
  // Mondays from 06:00 report-tz: snapshot last week once + email the owners the brand-safe weekly report.
  out.weekly_report = await (await import('./insights')).weeklySnapshotJob().catch((e) => { console.error('[weekly report]', e); return 0; });
  const fmtTime = (d: Date) => d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }) + ' PT';

  // Booking nudges at 1, 3, 7 days for applicants who never booked.
  const unbooked = await q(`select id, email, name, nudges_sent, submitted_at, resume_token from applications where stage in ('applied','auto_scored') and submitted_at is not null and not is_demo`);
  out.booking_nudges = 0;
  for (const a of unbooked) {
    const days = (Date.now() - new Date(a.submitted_at).getTime()) / 86400000;
    for (const d of [7, 3, 1]) {
      if (days >= d && (await once('applications', a.id, `book_${d}d`, a.nudges_sent))) { await sendEmail('booking_nudge', a.email, { name: a.name, booking_url: manageUrl(a.resume_token) }, a.id); out.booking_nudges++; break; }
    }
  }
  // Call reminders 24h and 1h before, from on-site bookings (keyed per booking time, so a reschedule re-arms them).
  const bset = await getBookingSettings();
  const calls = await q(`select b.id, b.starts_at, b.attendee_tz, b.reminders_sent, a.email, a.name, a.resume_token from bookings b join applications a on a.id=b.application_id
    where b.status='booked' and b.starts_at > now() and b.starts_at < now() + interval '25 hours'`);
  out.call_reminders = 0;
  for (const c of calls) {
    const hrs = (new Date(c.starts_at).getTime() - Date.now()) / 3600000;
    const kind = hrs <= 1.1 ? 'call_1h' : hrs <= 24.5 ? 'call_24h' : null;
    if (!kind) continue;
    const key = `${kind}:${new Date(c.starts_at).toISOString()}`;
    const claimed = await q(`update bookings set reminders_sent = reminders_sent || $2::jsonb where id=$1 and not (reminders_sent ? $3) returning id`, [c.id, JSON.stringify([key]), key]);
    if (!claimed.length) continue;
    await sendEmail(kind === 'call_1h' ? 'call_reminder_1h' : 'call_reminder_24h', c.email, {
      name: c.name, call_time: fmtInTz(new Date(c.starts_at), c.attendee_tz || bset.timezone),
      meeting_line: bset.meeting_link || "Video call. We'll send the link before the call.", manage_url: manageUrl(c.resume_token),
    }, c.id);
    out.call_reminders++;
  }
  // Coaching (growth) call reminders, same 24h / 1h rhythm.
  out.coaching_reminders = await (await import('./coaching')).sendCoachingReminders().catch(() => 0);
  // Invite reminders at 2 and 5 days. Token is not stored, so the reminder points to a resend request page.
  const invites = await q(`select id, email, name, created_at, expires_at, reminders_sent from invites where used_at is null and revoked_at is null and expires_at > now()`);
  out.invite_reminders = 0;
  for (const i of invites) {
    const days = (Date.now() - new Date(i.created_at).getTime()) / 86400000;
    for (const d of [5, 2]) {
      if (days >= d && (await once('invites', i.id, `inv_${d}d`, i.reminders_sent))) {
        await sendEmail('invite_reminder', i.email, { name: i.name, expires: fmtTime(new Date(i.expires_at)), invite_url: `${appUrl()}/invite/resend?email=${encodeURIComponent(i.email)}` }, i.id);
        out.invite_reminders++; break;
      }
    }
  }
  // Welcome sequence day 0/1/3/7 after onboarding.
  const partners = await q(`select id, email, display_name, onboarding, created_at, status, last_click_at, first_click_at from partners where not is_demo and status in ('active','onboarding')`);
  out.welcome = 0; out.inactivity = 0;
  for (const p of partners) {
    const ob = p.onboarding ?? {};
    const sent: string[] = ob.emails ?? [];
    const mark = async (k: string) => { sent.push(k); await q(`update partners set onboarding = onboarding || jsonb_build_object('emails', $2::jsonb) where id=$1`, [p.id, JSON.stringify(sent)]); };
    if (p.status === 'active' && ob.completed_at) {
      const days = (Date.now() - new Date(ob.completed_at).getTime()) / 86400000;
      for (const [d, tpl] of [[7, 'welcome_day7'], [3, 'welcome_day3'], [1, 'welcome_day1'], [0, 'welcome_day0']] as const) {
        if (days >= d && !sent.includes(tpl)) {
          const stats = await one(`select count(*) clicks, (select count(*) from posted_ledger where partner_id=$1 and kind='commission' and not sync_adj) conversions from clicks where partner_id=$1`, [p.id]);
          await sendEmail(tpl, p.email, { name: p.display_name, clicks: String(stats?.clicks ?? 0), conversions: String(stats?.conversions ?? 0) }, p.id);
          await mark(tpl); out.welcome++; break;
        }
      }
      // Inactivity: nudge at 7 and 14 days with no clicks, flag to the owner at 21.
      const since = p.last_click_at ?? ob.completed_at;
      const idle = (Date.now() - new Date(since).getTime()) / 86400000;
      for (const d of [21, 14, 7]) {
        const k = `idle_${d}_${new Date(since).toISOString().slice(0, 10)}`;
        if (idle >= d && !sent.includes(k)) {
          if (d === 21) await alertOwner(`Inactive partner: ${p.display_name}`, `${p.display_name} has had no clicks for 21 days.`);
          else await sendEmail('inactive_nudge', p.email, { name: p.display_name, days: String(d) }, p.id);
          await mark(k); out.inactivity++; break;
        }
      }
    }
  }
  return out;
}

/**
 * Claim a one-off side effect (an email) for a period. runJob retries a failed daily run every minute, so each
 * email is claimed per recipient and period first: a retry never re-sends what already went out.
 */
async function sendOnce(kind: string, period: string): Promise<boolean> {
  return (await q(`insert into job_claims(kind, period) values ($1, $2) on conflict do nothing returning kind`, [kind, period])).length > 0;
}

export async function runDaily(): Promise<Record<string, unknown>> {
  const laDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  // Keep comparison-page detection fresh for every Money.com offer link (never logs the page address).
  const lpChecked = await import('./comparison').then((m) => m.refreshAllLp()).catch((e) => { console.error('[daily] comparison check', String(e?.message ?? e)); return 0; });
  const s = await one(`select
      (select count(*) from applications where submitted_at > now() - interval '1 day') new_apps,
      (select count(*) from applications where call_at::date = (now() at time zone 'America/Los_Angeles')::date) calls_today,
      (select count(*) from applications where stage in ('call_done','call_booked','auto_scored')) waiting,
      (select display_name || ' (' || sum_net || ')' from (select p.display_name, sum(l.net_cents) sum_net from posted_ledger l join partners p on p.id=l.partner_id
          where l.occurred_at > now() - interval '7 days' and not p.is_demo group by p.display_name order by 2 desc limit 1) t) top_partner,
      (select max(finished_at) from sync_runs where status='ok') last_sync,
      (select count(*) from fraud_flags where status='open') open_flags`);
  const sync = s?.last_sync ? `last conversion sync ${new Date(s.last_sync).toISOString()}, ${s.open_flags} open flags` : `no syncs yet, ${s?.open_flags ?? 0} open flags`;
  const owners = await q(`select email from users where role in ('owner','admin')`);
  for (const o of owners) {
    if (!(await sendOnce(`mail:owner_digest:${String(o.email).toLowerCase()}`, laDay))) continue;
    await sendEmail('owner_digest', o.email, {
      new_apps: String(s?.new_apps ?? 0), calls_today: String(s?.calls_today ?? 0), waiting: String(s?.waiting ?? 0),
      top_partner: s?.top_partner ?? 'none yet', sync,
    });
  }
  // Monthly statement on the 1st.
  if (new Date().getUTCDate() === 1) {
    const month = new Date(Date.now() - 86400000).toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const rows = await q(`select p.id, p.email, p.display_name,
        coalesce(sum(l.net_cents) filter (where l.occurred_at >= (date_trunc('month', (now() at time zone report_tz()) - interval '1 day') at time zone report_tz())
          and l.occurred_at < (date_trunc('month', now() at time zone report_tz()) at time zone report_tz()) and l.status <> 'reversed'),0) net,
        coalesce(sum(l.net_cents) filter (where l.status='pending'),0) pending,
        coalesce(sum(l.net_cents) filter (where l.status='approved' and l.payout_id is null),0) approved,
        coalesce(sum(l.net_cents) filter (where l.status='paid'),0) paid
      from partners p left join posted_ledger l on l.partner_id=p.id where p.status='active' and not p.is_demo group by p.id`);
    const statementMonth = new Date().toISOString().slice(0, 7);
    for (const r of rows) if (await sendOnce(`mail:monthly_statement:${r.id}`, statementMonth)) await sendEmail('monthly_statement', r.email, { month, net: fmt(Number(r.net)), pending: fmt(Number(r.pending)), approved: fmt(Number(r.approved)), paid: fmt(Number(r.paid)) }, r.id);
  }
  // Reconciliation check: any of the last 7 days not matched to AdsByMoney.
  const gaps = await q(`select period_start::text d, ours_gross_cents o, theirs_gross_cents t from reconciliations
    where source='abm_day' and not matched and period_start >= current_date - 7 order by period_start`);
  if (gaps.length && (await sendOnce('mail:recon_gaps', laDay))) await alertOwner(`${gaps.length} day(s) not matched to AdsByMoney`, gaps.map((g: any) => `${g.d}: ours ${fmt(Number(g.o))} vs ${fmt(Number(g.t))}`).join('\n'));
  // Housekeeping.
  await q(`delete from sessions where expires_at < now()`);
  await q(`delete from job_claims where claimed_at < now() - interval '45 days'`);
  await q(`delete from sync_runs where started_at < now() - interval '180 days'`);
  const testPings = await (await import('./adminpolish-jobs')).cleanupTestPostbacks().catch(() => 0);
  return { digest: owners.length, recon_gaps: gaps.length, offer_pages_checked: lpChecked, test_pings_removed: testPings };
}

/** Once a day (after 9am LA): alert if yesterday's AdsByMoney report never arrived (Mac sync down / logged out). */
export async function abmStaleAlert(now = new Date()): Promise<number> {
  const la = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const v = Object.fromEntries(la.map((x) => [x.type, x.value]));
  if (Number(v.hour) < 9) return 0;
  const today = `${v.year}-${v.month}-${v.day}`;
  const live = await one(`select (exists (select 1 from reconciliations where source='abm_day') or exists (select 1 from partners where status='active' and not is_demo)) as live`);
  if (!live?.live) return 0;
  const got = await one(`select 1 from reconciliations where source='abm_day' and period_start = $1::date - 1`, [today]);
  if (got) return 0;
  const first = await q(`insert into job_claims(kind, period) values ('abm_stale_alert', $1) on conflict do nothing returning kind`, [today]);
  if (!first.length) return 0;
  await alertOwner("Yesterday's AdsByMoney revenue hasn't synced", 'The daily sync runs on your Mac at 6:15am. Make sure the Mac is awake, Chrome is open, and AdsByMoney is logged in. Clicks are still tracking.');
  return 1;
}

// ---------- CSV import (AdsByMoney report export) ----------
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

export interface ImportResult {
  mode: 'adsbymoney' | 'transactions'; rows: number; created: number; updated: number; unattributed: number; skipped: number;
  matched: number; mismatches: { key: string; ours: number; theirs: number }[]; partnerGaps: { partner: string; ours: number; theirs: number }[];
  unattributedCents: number; errors: string[];
  days: { date: string; ours: number; theirs: number; matched: boolean }[];
}

const UUIDRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Import an AdsByMoney report export (columns like Date, Campaign, Content Unit, S1, S2, S3, Clicks, RPC, Earnings),
 * or a generic per-transaction CSV (SubID/click_id, transaction id, payout, status).
 * AdsByMoney mode reconciles per S1 (our click_id) and per S2 (partner slug):
 *  - S1 with earnings and no conversion on our side -> conversion created (dedupe key csv-s1:{S1}, overwrite semantics)
 *  - S1 where totals differ -> reported as a mismatch (postback is the source of truth for amounts)
 *  - earnings without a valid S1 -> reported as unattributed dollars for the admin
 */
export async function importConversionsCsv(text: string, reportDate?: string): Promise<ImportResult> {
  const rows = parseCsv(text);
  const header = (rows.shift() ?? []).map((h) => h.trim().toLowerCase());
  const norm = (x: string) => x.replace(/[^a-z0-9]/g, '');
  const col = (...names: string[]) => header.findIndex((h) => names.some((n) => norm(h) === norm(n)));
  const res: ImportResult = { mode: 'transactions', rows: rows.length, created: 0, updated: 0, unattributed: 0, skipped: 0, matched: 0, mismatches: [], partnerGaps: [], unattributedCents: 0, errors: [], days: [] };
  const iS1 = col('s1'), iS2 = col('s2'), iEarn = col('earnings', 'publisher payout');
  const run = (await q(`insert into sync_runs(kind, status) values ('csv_import','running') returning id`))[0];

  if (iS1 >= 0 && iEarn >= 0) {
    // AdsByMoney SubID report: exact daily match (same logic as the automatic daily sync).
    res.mode = 'adsbymoney';
    const iDate = col('date'), iS3 = col('s3'), iCamp = col('campaign'), iCu = col('content unit'), iClicks = col('clicks');
    const byDay = new Map<string, AbmRow[]>();
    for (const [n, r] of rows.entries()) {
      if (/^(total|sum)/i.test((r[0] ?? '').trim()) || r.every((x) => !x?.trim())) continue;
      const raw = iDate >= 0 ? (r[iDate] ?? '').trim() : '';
      const d = raw ? (/^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : (Number.isNaN(Date.parse(raw)) ? '' : new Date(raw).toISOString().slice(0, 10))) : (reportDate ?? '');
      if (!d) { res.errors.push(`Row ${n + 2}: no report date. Pick the report date before importing.`); continue; }
      const list = byDay.get(d) ?? [];
      list.push({ s1: r[iS1], s2: iS2 >= 0 ? r[iS2] : null, s3: iS3 >= 0 ? r[iS3] : null, campaign: iCamp >= 0 ? r[iCamp] : null,
        content_unit: iCu >= 0 ? r[iCu] : null, clicks: iClicks >= 0 ? r[iClicks] : null, earnings: r[iEarn] ?? '' });
      byDay.set(d, list);
    }
    for (const [day, list] of byDay) {
      try {
        const out = await syncAbmDay(day, list, 'csv');
        res.days.push({ date: day, ours: out.ours_cents, theirs: out.theirs_cents, matched: out.matched });
        res.created += out.changes.created ?? 0;
        res.updated += (out.changes.resplit ?? 0) + (out.changes.adjusted ?? 0) + (out.changes.updated ?? 0);
        res.matched += out.matched ? 1 : 0;
        res.unattributedCents += out.house_cents;
        if (!out.matched) res.mismatches.push({ key: day, ours: out.ours_cents, theirs: out.theirs_cents });
        res.errors.push(...out.errors);
      } catch (e: any) { res.errors.push(`${day}: ${e.message}`); }
    }
  } else {
    const iSub = col('subid', 'sub id', 'sub1', 'click_id', 'clickid');
    const iTx = col('transaction id', 'txid', 'conversion id', 'transaction_id');
    const iPay = col('payout', 'earnings', 'commission', 'amount');
    const iStatus = col('status', 'conversion status');
    const iDate = col('date', 'conversion date', 'timestamp', 'created at');
    const tz = (await getSetting<string>('report_timezone')) || 'America/Los_Angeles';
    // A date-only value (2026-11-30) means that day in the report timezone, not UTC midnight (which is the previous evening in PT).
    const when = async (v: string | undefined): Promise<Date | undefined> => {
      const x = (v ?? '').trim();
      if (!x) return undefined;
      if (/^\d{4}-\d{2}-\d{2}$/.test(x)) return new Date((await one<{ t: string }>(`select (($1::date + time '12:00') at time zone $2) t`, [x, tz]))!.t);
      const d = new Date(x);
      return Number.isNaN(d.getTime()) ? undefined : d;
    };
    if (iSub < 0 && iTx < 0) res.errors.push('No S1 / SubID or transaction id column found. Export the AdsByMoney report with the SubID dimension.');
    else for (const [n, r] of rows.entries()) {
      try {
        const st = (r[iStatus] ?? '').trim().toLowerCase();
        // A network "Paid" status means the network paid us: approved. Only recordPayout marks partner money paid.
        const status = (/rev|reject|declin/.test(st) ? 'reversed' : /pend/.test(st) ? 'pending' : 'approved') as ConvStatus;
        const gross = iPay >= 0 && r[iPay]?.trim() ? parseDollars(r[iPay]) : null;
        const out = await ingestConversion({
          source: 'csv', clickId: iSub >= 0 ? r[iSub]?.trim() : null, externalId: iTx >= 0 ? r[iTx]?.trim() || null : null,
          status, grossCents: gross, occurredAt: iDate >= 0 ? await when(r[iDate]) : undefined, raw: Object.fromEntries(header.map((h, i) => [h, r[i]])),
        });
        if (!out.conversionId) res.skipped++;
        else if (out.created) { res.created++; if (out.unattributed) res.unattributed++; }
        else if (out.statusChanged) res.updated++;
      } catch (e: any) { res.errors.push(`Row ${n + 2}: ${e.message}`); }
    }
  }
  await q(`update sync_runs set status=$2, finished_at=now(), detail=$3 where id=$1`, [run.id, res.errors.length ? 'partial' : 'ok', JSON.stringify(res)]);
  return res;
}

/** Compare our totals with the network's for a period. Gap > tolerance alerts the admin. */
export async function reconcile(periodStart: string, periodEnd: string, theirsConversions: number, theirsGrossCents: number) {
  // Report-timezone days (like AdsByMoney); day-sync adjustment rows carry money only, so they count in gross, not in conversions.
  const ours = await one(`select count(*) filter (where status <> 'reversed' and dedupe_key not like 'net:abm-day:%') n, coalesce(sum(gross_cents) filter (where status <> 'reversed'),0) g
    from conversions where not is_demo and (occurred_at at time zone report_tz())::date between $1::date and $2::date`, [periodStart, periodEnd]);
  const r = (await q(`insert into reconciliations(period_start, period_end, ours_conversions, theirs_conversions, ours_gross_cents, theirs_gross_cents)
    values ($1,$2,$3,$4,$5,$6) returning *`, [periodStart, periodEnd, Number(ours?.n ?? 0), theirsConversions, Number(ours?.g ?? 0), theirsGrossCents]))[0];
  if (r.ours_conversions !== r.theirs_conversions || r.ours_gross_cents !== r.theirs_gross_cents) {
    await alertOwner('Reconciliation gap', `${periodStart} to ${periodEnd}: we have ${r.ours_conversions} conversions (${fmt(r.ours_gross_cents)}), AdsByMoney shows ${theirsConversions} (${fmt(theirsGrossCents)}).`);
  }
  return r;
}
