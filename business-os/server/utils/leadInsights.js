'use strict';

const { db } = require('../db/database');

const cleanKey = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);

/** Upserts one insight per (lead, source, field). Returns how many were saved. */
function saveInsights(leadId, source, insights) {
  if (!insights || typeof insights !== 'object') return 0;
  let n = 0;
  for (const [k, v] of Object.entries(insights)) {
    const field = cleanKey(k);
    const value = (v === null || v === undefined) ? '' : String(v).trim().slice(0, 1000);
    if (!field || !value) continue;
    db.prepare(`
      INSERT INTO lead_insights (lead_id, source, field, value) VALUES (?, ?, ?, ?)
      ON CONFLICT(lead_id, source, field)
      DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `).run(leadId, source, field, value);
    n += 1;
  }
  return n;
}

function getInsights(leadId) {
  return db.prepare(`
    SELECT source, field, value, updated_at FROM lead_insights
    WHERE lead_id = ? ORDER BY updated_at DESC
  `).all(leadId);
}

module.exports = { saveInsights, getInsights, cleanKey };
