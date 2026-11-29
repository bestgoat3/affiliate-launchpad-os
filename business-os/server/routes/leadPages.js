'use strict';

/**
 * Public API behind each lead's personal page (/r/:token).
 *
 *  GET  /api/p/:token              — what the page shows (first name + call time only)
 *  GET  /api/p/:token/slots        — open booking times (Calendly API, when configured)
 *  GET  /api/p/:token/calendar.ics — calendar file for the booked call (with reminders)
 *  GET  /api/p/:token/pass.pkpass  — Apple Wallet pass for the booked call (when configured)
 *  POST /api/p/:token/track        — page activity → ready score on the lead
 *  POST /api/p/:token/answer       — the lead's answers to the quick questions
 */

const express = require('express');
const { db }  = require('../db/database');
const { readyScore, pageUrl, baseUrl } = require('../utils/leadPages');
const { walletConfigured, buildCallPass } = require('../utils/walletPass');
const { saveInsights } = require('../utils/leadInsights');
const { questions, freeText } = require('../config/leadQuestions');

const router = express.Router();

const CALL_MINUTES = () => parseInt(process.env.PRECALL_CALL_MINUTES, 10) || 30;

function load(token) {
  const page = db.prepare('SELECT * FROM lead_pages WHERE token = ?').get(String(token || ''));
  if (!page) return {};
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(page.lead_id);
  return { page, lead };
}

function pageAnswers(leadId) {
  return db.prepare("SELECT field, value FROM lead_insights WHERE lead_id = ? AND source = 'page'").all(leadId);
}

function answeredCount(leadId) {
  const keys = questions.map(q => q.key);
  return pageAnswers(leadId).filter(r => keys.includes(r.field)).length;
}

function logActivity(leadId, type, description) {
  db.prepare(`
    INSERT INTO lead_activities (lead_id, user_id, activity_type, description)
    VALUES (?, NULL, ?, ?)
  `).run(leadId, type, description);
}

router.get('/:token', (req, res) => {
  const { page, lead } = load(req.params.token);
  if (!page || !lead) return res.status(404).json({ error: 'Page not found' });

  res.set('Cache-Control', 'no-store');
  res.json({
    first_name: lead.first_name,
    call_time:  lead.call_date || null,
    done:       !!page.done_at,
    questions,
    free_text:  freeText,
    answers:    Object.fromEntries(pageAnswers(lead.id).map(r => [r.field, r.value])),
    config: {
      brand:         process.env.PRECALL_BRAND || 'Affiliate Launchpad',
      video_url:     process.env.PRECALL_VIDEO_URL || null,
      video_blurb:   process.env.PRECALL_VIDEO_BLURB || null,
      dm_url:        process.env.PRECALL_DM_URL || null,
      deadline:      process.env.PRECALL_DEADLINE || null,
      call_minutes:  CALL_MINUTES(),
      call_location: process.env.PRECALL_CALL_LOCATION || null,
      wallet:        walletConfigured(),
    },
  });
});

router.get('/:token/slots', async (req, res) => {
  const { page, lead } = load(req.params.token);
  if (!page || !lead) return res.status(404).json({ error: 'Page not found' });
  res.set('Cache-Control', 'no-store');

  const prefill = new URLSearchParams();
  const name = `${lead.first_name} ${lead.last_name || ''}`.trim();
  if (name)       prefill.set('name', name);
  if (lead.email) prefill.set('email', lead.email);
  prefill.set('utm_content', page.token);
  const withPrefill = (url) => url + (url.includes('?') ? '&' : '?') + prefill.toString();

  // Same booking link the main landing page uses, unless CALENDLY_URL overrides it
  const fallback = withPrefill(process.env.CALENDLY_URL || 'https://calendly.com/goatecommgmt/book');
  const apiToken  = process.env.CALENDLY_TOKEN;
  const eventType = process.env.CALENDLY_EVENT_TYPE_URI;
  if (!apiToken || !eventType) return res.json({ slots: [], fallback_url: fallback });

  try {
    const days  = Math.min(parseInt(process.env.PRECALL_SLOT_DAYS, 10) || 3, 7);
    const start = new Date(Date.now() + 2 * 60 * 1000);
    const end   = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
    const qs = new URLSearchParams({
      event_type: eventType,
      start_time: start.toISOString(),
      end_time:   end.toISOString(),
    });
    const r = await fetch(`https://api.calendly.com/event_type_available_times?${qs}`, {
      headers: { Authorization: `Bearer ${apiToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`Calendly ${r.status}`);
    const body  = await r.json();
    const slots = (body.collection || [])
      .filter(s => s.status === 'available' && s.scheduling_url)
      .slice(0, parseInt(process.env.PRECALL_SLOT_MAX, 10) || 8)
      .map(s => ({ start: s.start_time, url: withPrefill(s.scheduling_url) }));
    return res.json({ slots, fallback_url: fallback });
  } catch (err) {
    console.error('[lead page slots]', err.message);
    return res.json({ slots: [], fallback_url: fallback });
  }
});

router.get('/:token/calendar.ics', (req, res) => {
  const { page, lead } = load(req.params.token);
  if (!page || !lead || !lead.call_date) return res.status(404).send('Not found');
  const start = new Date(lead.call_date);
  if (isNaN(start)) return res.status(404).send('Not found');
  const end   = new Date(start.getTime() + CALL_MINUTES() * 60000);
  const fmt   = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc   = v => String(v).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const brand = process.env.PRECALL_BRAND || 'Affiliate Launchpad';
  const link  = `${baseUrl(req)}/r/${page.token}`;
  const alarm = (trigger, text) => [
    'BEGIN:VALARM', `TRIGGER:${trigger}`, 'ACTION:DISPLAY', `DESCRIPTION:${esc(text)}`, 'END:VALARM',
  ];
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Affiliate Launchpad//Lead Page//EN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${page.token}@lead-page`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${esc(`Your ${brand} call`)}`,
    `DESCRIPTION:${esc(`Watch the short video before your call: ${link}`)}`,
    `URL:${link}`,
    ...(process.env.PRECALL_CALL_LOCATION ? [`LOCATION:${esc(process.env.PRECALL_CALL_LOCATION)}`] : []),
    ...alarm('-P1D',   'Your call is tomorrow'),
    ...alarm('-PT1H',  'Your call starts in 1 hour'),
    ...alarm('-PT10M', 'Your call starts in 10 minutes'),
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  res.set('Content-Type', 'text/calendar; charset=utf-8');
  // inline so iPhone opens its "Add to Calendar" sheet straight away
  res.set('Content-Disposition', 'inline; filename="your-call.ics"');
  res.set('Cache-Control', 'no-store');
  res.send(ics);
});

router.get('/:token/pass.pkpass', (req, res) => {
  const { page, lead } = load(req.params.token);
  if (!page || !lead || !lead.call_date || isNaN(new Date(lead.call_date)) || !walletConfigured()) {
    return res.status(404).send('Not found');
  }
  try {
    const buf = buildCallPass({
      token:       page.token,
      firstName:   lead.first_name,
      callTime:    lead.call_date,
      callMinutes: CALL_MINUTES(),
      brand:       process.env.PRECALL_BRAND || 'Affiliate Launchpad',
      location:    process.env.PRECALL_CALL_LOCATION || null,
      pageUrl:     pageUrl(page.token, req),
    });
    res.set('Content-Type', 'application/vnd.apple.pkpass');
    res.set('Content-Disposition', 'inline; filename="your-call.pkpass"');
    res.set('Cache-Control', 'no-store');
    res.send(buf);
  } catch (err) {
    console.error('[wallet pass]', err.message);
    res.status(500).send('Could not create pass');
  }
});

router.post('/:token/track', (req, res) => {
  const { page, lead } = load(req.params.token);
  if (!page || !lead) return res.status(404).json({ error: 'Page not found' });

  const event = String(req.body?.event || '');
  const value = Math.max(0, Math.min(100, parseInt(req.body?.value, 10) || 0));
  const p = { ...page };

  if (event === 'open') {
    p.open_count += 1;
    if (!p.opened_at) {
      p.opened_at = new Date().toISOString();
      logActivity(lead.id, 'page_opened', 'Opened their personal page');
    }
  } else if (event === 'video_play') {
    p.video_plays += 1;
  } else if (event === 'video_progress') {
    if (value > p.video_pct) {
      if (value >= 100 && p.video_pct < 100) logActivity(lead.id, 'video_watched', 'Watched the pre-call video to the end');
      p.video_pct = value;
    }
  } else if (event === 'done') {
    if (!p.done_at) {
      p.done_at = new Date().toISOString();
      logActivity(lead.id, 'page_done', 'Tapped DONE on their personal page');
    }
  } else if (event === 'calendar') {
    p.calendar_added = 1;
  } else if (event === 'faq') {
    p.faq_opens += 1;
  } else {
    return res.status(400).json({ error: 'Unknown event' });
  }

  p.ready_score = readyScore(p, answeredCount(lead.id));
  db.prepare(`
    UPDATE lead_pages
    SET opened_at = ?, open_count = ?, video_pct = ?, video_plays = ?, done_at = ?,
        calendar_added = ?, faq_opens = ?, ready_score = ?, updated_at = datetime('now')
    WHERE token = ?
  `).run(p.opened_at, p.open_count, p.video_pct, p.video_plays, p.done_at,
         p.calendar_added, p.faq_opens, p.ready_score, p.token);

  res.json({ ok: true });
});

router.post('/:token/answer', (req, res) => {
  const { page, lead } = load(req.params.token);
  if (!page || !lead) return res.status(404).json({ error: 'Page not found' });

  const key   = String(req.body?.key || '');
  const value = String(req.body?.value || '').trim().slice(0, 500);
  const q = questions.find(x => x.key === key);
  const ok = q ? q.options.includes(value) : (key === freeText.key && value.length > 0);
  if (!ok) return res.status(400).json({ error: 'Unknown question or answer' });

  const first = pageAnswers(lead.id).length === 0;
  saveInsights(lead.id, 'page', { [key]: value });
  if (first) logActivity(lead.id, 'questions_answered', 'Started answering the pre-call questions');

  db.prepare("UPDATE lead_pages SET ready_score = ?, updated_at = datetime('now') WHERE token = ?")
    .run(readyScore(page, answeredCount(lead.id)), page.token);
  res.json({ ok: true });
});

module.exports = router;
