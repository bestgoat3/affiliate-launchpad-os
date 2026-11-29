'use strict';

/**
 * Public API behind each lead's personal page (/r/:token).
 *
 *  GET  /api/p/:token              — what the page shows (first name + call time only)
 *  GET  /api/p/:token/slots        — open booking times (Calendly API, when configured)
 *  GET  /api/p/:token/calendar.ics — calendar file for the booked call
 *  POST /api/p/:token/track        — page activity → ready score on the lead
 */

const express = require('express');
const { db }  = require('../db/database');
const { readyScore } = require('../utils/leadPages');

const router = express.Router();

const CALL_MINUTES = () => parseInt(process.env.PRECALL_CALL_MINUTES, 10) || 30;

function load(token) {
  const page = db.prepare('SELECT * FROM lead_pages WHERE token = ?').get(String(token || ''));
  if (!page) return {};
  const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(page.lead_id);
  return { page, lead };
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
    config: {
      brand:         process.env.PRECALL_BRAND || 'Affiliate Launchpad',
      video_url:     process.env.PRECALL_VIDEO_URL || null,
      video_blurb:   process.env.PRECALL_VIDEO_BLURB || null,
      dm_url:        process.env.PRECALL_DM_URL || null,
      deadline:      process.env.PRECALL_DEADLINE || null,
      call_minutes:  CALL_MINUTES(),
      call_location: process.env.PRECALL_CALL_LOCATION || null,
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

  const fallback = process.env.CALENDLY_URL ? withPrefill(process.env.CALENDLY_URL) : null;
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
  const brand = (process.env.PRECALL_BRAND || 'Affiliate Launchpad').replace(/[,;\\\r\n]/g, ' ');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Affiliate Launchpad//Lead Page//EN',
    'BEGIN:VEVENT',
    `UID:${page.token}@lead-page`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:Your ${brand} call`,
    'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Your call starts in 15 minutes', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  res.set('Content-Type', 'text/calendar; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="your-call.ics"');
  res.send(ics);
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

  p.ready_score = readyScore(p);
  db.prepare(`
    UPDATE lead_pages
    SET opened_at = ?, open_count = ?, video_pct = ?, video_plays = ?, done_at = ?,
        calendar_added = ?, faq_opens = ?, ready_score = ?, updated_at = datetime('now')
    WHERE token = ?
  `).run(p.opened_at, p.open_count, p.video_pct, p.video_plays, p.done_at,
         p.calendar_added, p.faq_opens, p.ready_score, p.token);

  res.json({ ok: true });
});

module.exports = router;
