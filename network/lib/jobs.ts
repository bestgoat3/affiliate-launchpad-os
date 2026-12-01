import { q, one } from './db';
import { sendEmail, alertOwner } from './email';
import { appUrl } from './settings';
import { fmt } from './money';
import { ingestConversion, upsertNetworkAmount, type ConvStatus } from './ledger';
import { parseDollars } from './money';

async function once(table: 'applications' | 'invites', id: string, key: string, current: string[]): Promise<boolean> {
  if (current.includes(key)) return false;
  const col = table === 'applications' ? 'nudges_sent' : 'reminders_sent';
  await q(`update ${table} set ${col} = ${col} || $2::jsonb where id=$1`, [id, JSON.stringify([key])]);
  return true;
}

/** Runs every hour from cron. Every step is idempotent (sent markers stored on the row). */
export async function runHourly(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const fmtTime = (d: Date) => d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }) + ' PT';

  // Booking nudges at 1, 3, 7 days for applicants who never booked.
  const unbooked = await q(`select id, email, name, nudges_sent, submitted_at from applications where stage in ('applied','auto_scored') and submitted_at is not null and not is_demo`);
  out.booking_nudges = 0;
  for (const a of unbooked) {
    const days = (Date.now() - new Date(a.submitted_at).getTime()) / 86400000;
    for (const d of [7, 3, 1]) {
      if (days >= d && (await once('applications', a.id, `book_${d}d`, a.nudges_sent))) { await sendEmail('booking_nudge', a.email, { name: a.name }, a.id); out.booking_nudges++; break; }
    }
  }
  // Call reminders 24h and 1h before.
  const calls = await q(`select id, email, name, call_at, nudges_sent from applications where stage='call_booked' and call_at > now() and call_at < now() + interval '25 hours'`);
  out.call_reminders = 0;
  for (const a of calls) {
    const hrs = (new Date(a.call_at).getTime() - Date.now()) / 3600000;
    const key = hrs <= 1.1 ? 'call_1h' : 'call_24h';
    if (await once('applications', a.id, key, a.nudges_sent)) {
      await sendEmail(key === 'call_1h' ? 'call_reminder_1h' : 'call_reminder_24h', a.email, { name: a.name, call_time: fmtTime(new Date(a.call_at)) }, a.id);
      out.call_reminders++;
    }
  }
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
          const stats = await one(`select count(*) clicks, (select count(*) from ledger where partner_id=$1 and kind='commission') conversions from clicks where partner_id=$1`, [p.id]);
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

export async function runDaily(): Promise<Record<string, unknown>> {
  const s = await one(`select
      (select count(*) from applications where submitted_at > now() - interval '1 day') new_apps,
      (select count(*) from applications where call_at::date = (now() at time zone 'America/Los_Angeles')::date) calls_today,
      (select count(*) from applications where stage in ('call_done','call_booked','auto_scored')) waiting,
      (select display_name || ' (' || sum_net || ')' from (select p.display_name, sum(l.net_cents) sum_net from ledger l join partners p on p.id=l.partner_id
          where l.occurred_at > now() - interval '7 days' and not p.is_demo group by p.display_name order by 2 desc limit 1) t) top_partner,
      (select max(finished_at) from sync_runs where status='ok') last_sync,
      (select count(*) from fraud_flags where status='open') open_flags`);
  const sync = s?.last_sync ? `last conversion sync ${new Date(s.last_sync).toISOString()}, ${s.open_flags} open flags` : `no syncs yet, ${s?.open_flags ?? 0} open flags`;
  const owners = await q(`select email from users where role in ('owner','admin')`);
  for (const o of owners) {
    await sendEmail('owner_digest', o.email, {
      new_apps: String(s?.new_apps ?? 0), calls_today: String(s?.calls_today ?? 0), waiting: String(s?.waiting ?? 0),
      top_partner: s?.top_partner ?? 'none yet', sync,
    });
  }
  // Monthly statement on the 1st.
  if (new Date().getUTCDate() === 1) {
    const month = new Date(Date.now() - 86400000).toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const rows = await q(`select p.id, p.email, p.display_name,
        coalesce(sum(l.net_cents) filter (where l.occurred_at >= date_trunc('month', now() - interval '1 day') and l.occurred_at < date_trunc('month', now()) and l.status <> 'reversed'),0) net,
        coalesce(sum(l.net_cents) filter (where l.status='pending'),0) pending,
        coalesce(sum(l.net_cents) filter (where l.status='approved' and l.payout_id is null),0) approved,
        coalesce(sum(l.net_cents) filter (where l.status='paid'),0) paid
      from partners p left join ledger l on l.partner_id=p.id where p.status='active' and not p.is_demo group by p.id`);
    for (const r of rows) await sendEmail('monthly_statement', r.email, { month, net: fmt(Number(r.net)), pending: fmt(Number(r.pending)), approved: fmt(Number(r.approved)), paid: fmt(Number(r.paid)) }, r.id);
  }
  return { digest: owners.length };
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
export async function importConversionsCsv(text: string): Promise<ImportResult> {
  const rows = parseCsv(text);
  const header = (rows.shift() ?? []).map((h) => h.trim().toLowerCase());
  const norm = (x: string) => x.replace(/[^a-z0-9]/g, '');
  const col = (...names: string[]) => header.findIndex((h) => names.some((n) => norm(h) === norm(n)));
  const res: ImportResult = { mode: 'transactions', rows: rows.length, created: 0, updated: 0, unattributed: 0, skipped: 0, matched: 0, mismatches: [], partnerGaps: [], unattributedCents: 0, errors: [] };
  const iS1 = col('s1'), iS2 = col('s2'), iEarn = col('earnings', 'publisher payout');
  const run = (await q(`insert into sync_runs(kind, status) values ('csv_import','running') returning id`))[0];

  if (iS1 >= 0 && iEarn >= 0) {
    res.mode = 'adsbymoney';
    const iDate = col('date');
    const byClick = new Map<string, { cents: number; date?: string; raw: Record<string, string> }>();
    const byPartner = new Map<string, number>();
    for (const [n, r] of rows.entries()) {
      let cents = 0;
      try { cents = r[iEarn]?.trim() ? parseDollars(r[iEarn]) : 0; } catch { res.errors.push(`Row ${n + 2}: bad earnings "${r[iEarn]}"`); continue; }
      const s1 = (r[iS1] ?? '').trim();
      const s2 = iS2 >= 0 ? (r[iS2] ?? '').trim().toLowerCase() : '';
      if (/^(total|sum)/i.test(r[0] ?? '')) continue;
      if (s2) byPartner.set(s2, (byPartner.get(s2) ?? 0) + cents);
      if (!UUIDRE.test(s1)) { if (cents) { res.unattributedCents += cents; res.unattributed++; } continue; }
      const cur = byClick.get(s1) ?? { cents: 0, raw: Object.fromEntries(header.map((h, i) => [h, r[i]])) };
      cur.cents += cents;
      if (iDate >= 0 && r[iDate]) cur.date = r[iDate];
      byClick.set(s1, cur);
    }
    for (const [clickId, v] of byClick) {
      const ours = Number((await one(`select coalesce(sum(gross_cents) filter (where status <> 'reversed'),0) g, count(*) n from conversions where click_id=$1`, [clickId]))?.g ?? 0);
      if (ours === v.cents) { res.matched++; continue; }
      const hasOther = await one(`select 1 from conversions where click_id=$1 and dedupe_key <> $2`, [clickId, `net:csv-s1:${clickId}`]);
      if (hasOther) { res.mismatches.push({ key: clickId, ours, theirs: v.cents }); continue; }
      try {
        const out = await upsertNetworkAmount({ source: 'csv', txid: `csv-s1:${clickId}`, clickId, amountCents: v.cents, occurredAt: v.date ? new Date(v.date) : undefined, raw: v.raw });
        if (out.created) res.created++; else if (out.statusChanged) res.updated++; else res.skipped++;
      } catch (e: any) { res.errors.push(`S1 ${clickId}: ${e.message}`); }
    }
    for (const [slug, theirs] of byPartner) {
      const ours = Number((await one(`select coalesce(sum(c.gross_cents) filter (where c.status <> 'reversed'),0) g from conversions c join partners p on p.id=c.partner_id where p.slug=$1`, [slug]))?.g ?? 0);
      if (ours !== theirs) res.partnerGaps.push({ partner: slug, ours, theirs });
    }
    if (res.mismatches.length || res.partnerGaps.length || res.unattributedCents) {
      await alertOwner('CSV import found gaps', `${res.mismatches.length} click mismatches, ${res.partnerGaps.length} partner total gaps, ${fmt(res.unattributedCents)} earnings without an S1 click ID.`);
    }
  } else {
    const iSub = col('subid', 'sub id', 'sub1', 'click_id', 'clickid');
    const iTx = col('transaction id', 'txid', 'conversion id', 'transaction_id');
    const iPay = col('payout', 'earnings', 'commission', 'amount');
    const iStatus = col('status', 'conversion status');
    const iDate = col('date', 'conversion date', 'timestamp', 'created at');
    if (iSub < 0 && iTx < 0) res.errors.push('No S1 / SubID or transaction id column found. Export the AdsByMoney report with the SubID dimension.');
    else for (const [n, r] of rows.entries()) {
      try {
        const st = (r[iStatus] ?? '').trim().toLowerCase();
        const status = (/rev|reject|declin/.test(st) ? 'reversed' : /pend/.test(st) ? 'pending' : /paid/.test(st) ? 'paid' : 'approved') as ConvStatus;
        const gross = iPay >= 0 && r[iPay]?.trim() ? parseDollars(r[iPay]) : null;
        const out = await ingestConversion({
          source: 'csv', clickId: iSub >= 0 ? r[iSub]?.trim() : null, externalId: iTx >= 0 ? r[iTx]?.trim() || null : null,
          status, grossCents: gross, occurredAt: iDate >= 0 && r[iDate] ? new Date(r[iDate]) : undefined, raw: Object.fromEntries(header.map((h, i) => [h, r[i]])),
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
  const ours = await one(`select count(*) filter (where status <> 'reversed') n, coalesce(sum(gross_cents) filter (where status <> 'reversed'),0) g
    from conversions where not is_demo and occurred_at::date between $1::date and $2::date`, [periodStart, periodEnd]);
  const r = (await q(`insert into reconciliations(period_start, period_end, ours_conversions, theirs_conversions, ours_gross_cents, theirs_gross_cents)
    values ($1,$2,$3,$4,$5,$6) returning *`, [periodStart, periodEnd, Number(ours?.n ?? 0), theirsConversions, Number(ours?.g ?? 0), theirsGrossCents]))[0];
  if (r.ours_conversions !== r.theirs_conversions || r.ours_gross_cents !== r.theirs_gross_cents) {
    await alertOwner('Reconciliation gap', `${periodStart} to ${periodEnd}: we have ${r.ours_conversions} conversions (${fmt(r.ours_gross_cents)}), AdsByMoney shows ${theirsConversions} (${fmt(theirsGrossCents)}).`);
  }
  return r;
}
