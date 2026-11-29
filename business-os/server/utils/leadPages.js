'use strict';

const crypto = require('crypto');
const { db } = require('../db/database');

function slug(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'you';
}

/** Returns the lead's page row, creating it on first use. */
function ensureLeadPage(leadId, bookedBy) {
  let page = db.prepare('SELECT * FROM lead_pages WHERE lead_id = ?').get(leadId);
  if (!page) {
    const lead = db.prepare('SELECT first_name FROM leads WHERE id = ?').get(leadId);
    if (!lead) return null;
    const token = `${slug(lead.first_name)}-${crypto.randomBytes(5).toString('hex')}`;
    db.prepare('INSERT INTO lead_pages (token, lead_id, booked_by) VALUES (?, ?, ?)')
      .run(token, leadId, bookedBy || null);
    page = db.prepare('SELECT * FROM lead_pages WHERE lead_id = ?').get(leadId);
  } else if (bookedBy && page.booked_by !== bookedBy) {
    db.prepare("UPDATE lead_pages SET booked_by = ?, updated_at = datetime('now') WHERE token = ?")
      .run(bookedBy, page.token);
    page.booked_by = bookedBy;
  }
  return page;
}

/** Site address for links: PUBLIC_BASE_URL, else the address the request came in on. */
function baseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  if (!req) return '';
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host  = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}

function pageUrl(token, req) {
  return `${baseUrl(req)}/r/${token}`;
}

/** 0-100: opened 10, video up to 40, DONE 15, calendar 10, FAQ 5, questions answered 5 each up to 20. */
function readyScore(p, answers = 0) {
  return Math.min(100,
    (p.opened_at ? 10 : 0) +
    Math.round((p.video_pct || 0) * 0.4) +
    (p.done_at ? 15 : 0) +
    (p.calendar_added ? 10 : 0) +
    (p.faq_opens ? 5 : 0) +
    Math.min(answers, 4) * 5);
}

module.exports = { ensureLeadPage, pageUrl, baseUrl, readyScore };
