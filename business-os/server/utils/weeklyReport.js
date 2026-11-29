'use strict';

/**
 * Weekly report: what was learned about leads in the last 7 days, and which
 * kinds of lead book, show up and buy. Built from the CRM database only.
 */

const { db } = require('../db/database');
const { questions, freeText } = require('../config/leadQuestions');
const { sendEmail } = require('./notifications');

const SHOWED = ['Call Completed', 'Proposal Sent', 'Closed Won', 'Onboarding', 'Active Client', 'Upsell Opportunity'];
const CLOSED = ['Closed Won', 'Onboarding', 'Active Client', 'Upsell Opportunity'];
const LABELS = Object.fromEntries(questions.map(q => [q.key, q.label]));
LABELS[freeText.key] = freeText.label;

const sqlTime = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
const inList = (arr) => arr.map(s => `'${s}'`).join(',');

function funnel(from, to) {
  const a = sqlTime(from), b = sqlTime(to);
  const acts = (type, like) => db.prepare(`
    SELECT COUNT(DISTINCT lead_id) AS n FROM lead_activities
    WHERE activity_type = ? AND created_at >= ? AND created_at <= ? ${like ? 'AND description LIKE ?' : ''}
  `).get(...(like ? [type, a, b, like] : [type, a, b])).n;
  return {
    new_leads:       db.prepare('SELECT COUNT(*) AS n FROM leads WHERE created_at >= ? AND created_at <= ?').get(a, b).n,
    calls_booked:    acts('call_booked'),
    pages_opened:    acts('page_opened'),
    videos_finished: acts('video_watched'),
    done_tapped:     acts('page_done'),
    answered:        db.prepare(`SELECT COUNT(DISTINCT lead_id) AS n FROM lead_insights WHERE source = 'page' AND created_at >= ? AND created_at <= ?`).get(a, b).n,
    calls_completed: acts('stage_change', '%to "Call Completed"%'),
    closed:          acts('stage_change', '%to "Closed Won"%'),
  };
}

function segmentRows(rows) {
  return rows.map(r => ({
    value: r.value, leads: r.leads, booked: r.booked, showed: r.showed, closed: r.closed,
    show_rate: pct(r.showed, r.booked), close_rate: pct(r.closed, r.showed),
  }));
}

/** All-time: for each answer, how many leads booked, showed and bought. */
function segments() {
  const cols = `
    COUNT(*) AS leads,
    SUM(CASE WHEN l.call_date IS NOT NULL OR l.stage != 'New Lead' THEN 1 ELSE 0 END) AS booked,
    SUM(CASE WHEN l.stage IN (${inList(SHOWED)}) THEN 1 ELSE 0 END) AS showed,
    SUM(CASE WHEN l.stage IN (${inList(CLOSED)}) THEN 1 ELSE 0 END) AS closed`;
  const out = [];
  for (const q of questions) {
    // one answer per lead per question: their own page answer wins over the setter's
    const rows = db.prepare(`
      SELECT i.value AS value, ${cols}
      FROM leads l
      JOIN lead_insights i ON i.id = (
        SELECT id FROM lead_insights
        WHERE lead_id = l.id AND field = ?
        ORDER BY CASE source WHEN 'page' THEN 0 WHEN 'closer' THEN 1 ELSE 2 END LIMIT 1)
      GROUP BY i.value ORDER BY closed DESC, showed DESC, leads DESC
    `).all(q.key);
    out.push({ key: q.key, label: q.label, rows: segmentRows(rows) });
  }
  const bySource = db.prepare(`
    SELECT COALESCE(NULLIF(l.source, ''), 'Unknown') AS value, ${cols}
    FROM leads l GROUP BY value ORDER BY closed DESC, showed DESC, leads DESC
  `).all();
  out.push({ key: 'source', label: 'Where the lead came from', rows: segmentRows(bySource) });
  return out;
}

function readyBuckets() {
  return db.prepare(`
    SELECT CASE WHEN p.ready_score >= 70 THEN '70–100' WHEN p.ready_score >= 40 THEN '40–69' ELSE '0–39' END AS value,
      COUNT(*) AS leads, COUNT(*) AS booked,
      SUM(CASE WHEN l.stage IN (${inList(SHOWED)}) THEN 1 ELSE 0 END) AS showed,
      SUM(CASE WHEN l.stage IN (${inList(CLOSED)}) THEN 1 ELSE 0 END) AS closed
    FROM lead_pages p JOIN leads l ON l.id = p.lead_id
    WHERE l.call_date IS NOT NULL
    GROUP BY value ORDER BY value DESC
  `).all().map(r => ({ ...r, show_rate: pct(r.showed, r.booked), close_rate: pct(r.closed, r.showed) }));
}

function buildWeeklyReport(now = new Date()) {
  const to = now, from = new Date(now.getTime() - 7 * 86400000), prevFrom = new Date(from.getTime() - 7 * 86400000);
  const a = sqlTime(from), b = sqlTime(to);
  const choiceKeys = questions.map(q => q.key);

  const newAnswers = questions.map(q => ({
    key: q.key, label: q.label,
    rows: db.prepare(`
      SELECT value, COUNT(DISTINCT lead_id) AS leads FROM lead_insights
      WHERE field = ? AND updated_at >= ? AND updated_at <= ?
      GROUP BY value ORDER BY leads DESC
    `).all(q.key, a, b),
  }));

  // Everything said in the lead's own words, or noted by the setter/closer
  const verbatims = db.prepare(`
    SELECT l.first_name AS name, l.stage AS stage, i.source, i.field, i.value
    FROM lead_insights i JOIN leads l ON l.id = i.lead_id
    WHERE i.updated_at >= ? AND i.updated_at <= ? AND i.field NOT IN (${inList(choiceKeys)})
    ORDER BY i.updated_at DESC LIMIT 60
  `).all(a, b).map(v => ({ ...v, label: LABELS[v.field] || v.field.replace(/_/g, ' ') }));

  const bookedNoInsight = db.prepare(`
    SELECT COUNT(*) AS n FROM leads l
    WHERE l.call_date IS NOT NULL AND l.updated_at >= ? AND l.updated_at <= ?
      AND NOT EXISTS (SELECT 1 FROM lead_insights i WHERE i.lead_id = l.id)
  `).get(a, b).n;

  const report = {
    period: { from: from.toISOString(), to: to.toISOString() },
    funnel: { this_week: funnel(from, to), last_week: funnel(prevFrom, from) },
    new_answers: newAnswers,
    verbatims,
    segments: segments(),
    ready_score: readyBuckets(),
    gaps: { booked_with_nothing_known: bookedNoInsight },
  };
  report.highlights = highlights(report);
  return report;
}

function highlights(r) {
  const out = [];
  const f = r.funnel.this_week, p = r.funnel.last_week;
  out.push(`${f.new_leads} new leads and ${f.calls_booked} calls booked this week (last week: ${p.new_leads} and ${p.calls_booked}).`);
  if (f.calls_completed || f.closed) out.push(`${f.calls_completed} calls completed and ${f.closed} closed (last week: ${p.calls_completed} and ${p.closed}).`);
  for (const q of r.new_answers) {
    if (q.rows[0]) out.push(`"${q.label}" — most common answer this week: ${q.rows[0].value} (${q.rows[0].leads} lead${q.rows[0].leads === 1 ? "" : "s"}).`);
  }
  for (const s of r.segments) {
    const best = s.rows.filter(x => x.showed >= 3 && x.close_rate !== null).sort((x, y) => y.close_rate - x.close_rate)[0];
    if (best && best.closed) out.push(`Best buyers by "${s.label}": ${best.value} — ${best.closed} of ${best.showed} calls closed (${best.close_rate}%).`);
  }
  if (r.gaps.booked_with_nothing_known) out.push(`${r.gaps.booked_with_nothing_known} booked leads this week have nothing recorded about what they want.`);
  if (!r.segments.some(s => s.rows.some(x => x.showed >= 3))) out.push('Not enough completed calls yet to say who buys; the tables below fill in as calls are marked in the pipeline.');
  return out;
}

// ─── Email rendering ─────────────────────────────────────────────────────────
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FUNNEL_LABELS = {
  new_leads: 'New leads', calls_booked: 'Calls booked', pages_opened: 'Personal pages opened',
  videos_finished: 'Prep video finished', done_tapped: 'Tapped DONE', answered: 'Answered the questions',
  calls_completed: 'Calls completed', closed: 'Closed',
};

function renderHtml(r) {
  const td = 'style="padding:6px 10px;border-bottom:1px solid #e5e5e5;text-align:left"';
  const table = (head, rows) => `<table style="border-collapse:collapse;font-size:14px;margin:6px 0 18px">
    <tr>${head.map(h => `<th ${td}>${esc(h)}</th>`).join('')}</tr>
    ${rows.map(row => `<tr>${row.map(c => `<td ${td}>${esc(c ?? '—')}</td>`).join('')}</tr>`).join('')}</table>`;
  const rate = (v) => (v === null ? '—' : `${v}%`);
  const d = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: process.env.REPORT_TZ || 'America/New_York' });

  let h = `<div style="font-family:system-ui,Arial,sans-serif;color:#111;max-width:720px">
    <h2>Weekly lead report: ${d(r.period.from)} – ${d(r.period.to)}</h2>
    <h3>What stood out</h3><ul>${r.highlights.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h3>Funnel</h3>${table(['', 'This week', 'Last week'],
      Object.keys(FUNNEL_LABELS).map(k => [FUNNEL_LABELS[k], r.funnel.this_week[k], r.funnel.last_week[k]]))}
    <h3>What leads told us this week</h3>`;
  for (const q of r.new_answers) {
    h += `<p><b>${esc(q.label)}</b></p>` + (q.rows.length ? table(['Answer', 'Leads'], q.rows.map(x => [x.value, x.leads])) : '<p>No answers yet.</p>');
  }
  h += '<h3>In their own words, and notes from DMs and calls</h3>' + (r.verbatims.length
    ? `<ul>${r.verbatims.map(v => `<li><b>${esc(v.name)}</b> (${esc(v.stage)}, ${esc(v.label)}, via ${esc(v.source)}): ${esc(v.value)}</li>`).join('')}</ul>`
    : '<p>Nothing recorded this week.</p>');
  h += '<h3>Who books, shows up and buys (all time)</h3>';
  for (const s of r.segments) {
    if (!s.rows.length) continue;
    h += `<p><b>${esc(s.label)}</b></p>` + table(['Answer', 'Leads', 'Booked', 'Showed', 'Closed', 'Show rate', 'Close rate'],
      s.rows.map(x => [x.value, x.leads, x.booked, x.showed, x.closed, rate(x.show_rate), rate(x.close_rate)]));
  }
  if (r.ready_score.length) {
    h += '<h3>Ready score vs. outcome (booked leads, all time)</h3>' + table(['Ready score', 'Booked', 'Showed', 'Closed', 'Show rate', 'Close rate'],
      r.ready_score.map(x => [x.value, x.booked, x.showed, x.closed, rate(x.show_rate), rate(x.close_rate)]));
  }
  return h + '</div>';
}

/** Builds, stores and emails the report. */
async function sendWeeklyReport(now = new Date()) {
  const report = buildWeeklyReport(now);
  const info = await sendEmail({
    subject: `Weekly lead report: ${report.highlights[0] || ''}`.slice(0, 140),
    html: renderHtml(report),
  });
  db.prepare('INSERT INTO weekly_reports (period_end, report, emailed) VALUES (?, ?, ?)')
    .run(report.period.to, JSON.stringify(report), info ? 1 : 0);
  return { report, emailed: !!info };
}

// ─── Scheduler: Sunday 9pm in REPORT_TZ ──────────────────────────────────────
function localParts(now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: process.env.REPORT_TZ || 'America/New_York',
    weekday: 'short', hour: 'numeric', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const g = (t) => parts.find(p => p.type === t).value;
  return { weekday: g('weekday'), hour: parseInt(g('hour'), 10), date: `${g('year')}-${g('month')}-${g('day')}` };
}

function isDue(now = new Date()) {
  const day  = process.env.REPORT_DAY || 'Sun';
  const hour = parseInt(process.env.REPORT_HOUR, 10);
  const p = localParts(now);
  if (p.weekday !== day || p.hour < (isNaN(hour) ? 21 : hour)) return null;
  const last = db.prepare("SELECT value FROM settings WHERE key = 'weekly_report_last_sent'").get();
  return last && last.value === p.date ? null : p.date;
}

function startWeeklyReportScheduler() {
  const tick = async () => {
    try {
      const date = isDue();
      if (!date) return;
      // mark first so a slow send can't fire twice
      db.prepare(`
        INSERT INTO settings (key, value) VALUES ('weekly_report_last_sent', ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
      `).run(date);
      const { emailed } = await sendWeeklyReport();
      console.log(`[weekly report] built for ${date}; emailed: ${emailed}`);
    } catch (err) {
      console.error('[weekly report]', err.message);
    }
  };
  const timer = setInterval(tick, 60 * 1000);
  timer.unref();
  return timer;
}

module.exports = { buildWeeklyReport, renderHtml, sendWeeklyReport, startWeeklyReportScheduler, isDue };
