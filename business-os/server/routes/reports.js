'use strict';

/**
 *  GET  /api/reports/weekly          — the report for the last 7 days, built now
 *  GET  /api/reports/weekly/history  — stored Sunday reports, newest first
 *  POST /api/reports/weekly/send     — build, store and email it now (admin)
 */

const express = require('express');
const { db }  = require('../db/database');
const { authenticate } = require('../middleware/auth');
const { requireStaff, requireAdmin } = require('../middleware/roles');
const { buildWeeklyReport, sendWeeklyReport } = require('../utils/weeklyReport');

const router = express.Router();
router.use(authenticate);

router.get('/weekly', requireStaff, (req, res) => {
  res.json({ report: buildWeeklyReport() });
});

router.get('/weekly/history', requireStaff, (req, res) => {
  const rows = db.prepare('SELECT id, period_end, report, emailed, created_at FROM weekly_reports ORDER BY id DESC LIMIT 26').all();
  res.json({ reports: rows.map(r => ({ id: r.id, period_end: r.period_end, emailed: !!r.emailed, created_at: r.created_at, report: JSON.parse(r.report) })) });
});

router.post('/weekly/send', requireAdmin, async (req, res) => {
  try {
    const { report, emailed } = await sendWeeklyReport();
    res.json({ success: true, emailed, report });
  } catch (err) {
    console.error('[weekly report send]', err);
    res.status(500).json({ error: 'Failed to send weekly report' });
  }
});

module.exports = router;
