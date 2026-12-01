import './helpers';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { NextRequest } from 'next/server';
import { makePartner, offer, makeClick } from './helpers';
import { q } from '../lib/db';
import { ingestConversion } from '../lib/ledger';
import { buildCreatorLedger, storeBackup, type CreatorLedger } from '../lib/backup';
import { sheetFeedKey, safeEqual, validSheetKey, CREATORS_COLUMNS, DAILY_COLUMNS } from '../lib/sheet-feed';

/** Minimal RFC 4180 parser (quoted cells, doubled quotes, CRLF rows). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\r' && text[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const SECRET = 'sheet-feed-test-secret-0123456789';
const NOW = new Date('2031-05-15T19:00:00Z'); // 12:00 PDT, May 15
const MONEY = /^-?\d+\.\d{2}$/;
let GET: (req: NextRequest, ctx: { params: Promise<{ feed: string }> }) => Promise<Response>;
const call = (feed: string, key?: string | null) =>
  GET(new NextRequest(`http://localhost/api/sheet/${feed}${key != null ? `?key=${encodeURIComponent(key)}` : ''}`), { params: Promise.resolve({ feed }) });

let pid = '', demoId = '', prevCron: string | undefined, prevPostback: string | undefined;

beforeAll(async () => {
  prevCron = process.env.CRON_SECRET; prevPostback = process.env.POSTBACK_TOKEN;
  process.env.CRON_SECRET = SECRET;
  ({ GET } = await import('../app/api/sheet/[feed]/route'));
  const p = await makePartner({ cut: 3000 });
  pid = p.id;
  await q(`update partners set display_name = $2, profile = $3, socials = $4 where id=$1`, [pid, '=HYPERLINK("http://evil.example")',
    JSON.stringify({ legal_name: '@SUM(1,2)', phone: '+1 555 201 3344', primary_platform: 'tiktok' }), JSON.stringify([{ platform: 'tiktok', handle: 'ana, "money"' }])]);
  const o = await offer();
  for (const [i, ts] of ['2031-05-15T17:00:00Z', '2031-05-14T17:00:00Z', '2031-05-14T06:30:00Z', '2031-04-20T17:00:00Z'].entries()) {
    const click = await makeClick(pid, o.id);
    await ingestConversion({ source: 'postback', clickId: click, externalId: `sf-${pid}-${i}`, status: i === 3 ? 'approved' : 'pending', grossCents: 10000, occurredAt: new Date(ts) });
  }
  const demo = await makePartner({ demo: true });
  demoId = demo.id;

  // Older nightly backup stored before conversions_today existed: the feed recomputes it from the ledger.
  const old = await buildCreatorLedger(new Date('2031-05-14T19:00:00Z'));
  for (const c of old.creators) delete c.conversions_today;
  await storeBackup(old, '2031-05-14');
  // Latest nightly backup; a demo row slipped into the snapshot and a negative day (clawback) for our creator.
  const l: CreatorLedger = await buildCreatorLedger(NOW);
  const mine = l.creators.find((c) => c.partner_id === pid)!;
  mine.net_today_cents = -1250;
  l.creators.push({ ...mine, partner_id: demoId, display_name: 'Demo Creator', email: 'demo@example.com' });
  await storeBackup(l, '2031-05-15');
});

afterAll(() => {
  if (prevCron === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = prevCron;
  if (prevPostback === undefined) delete process.env.POSTBACK_TOKEN; else process.env.POSTBACK_TOKEN = prevPostback;
});

describe('sheet feed key', () => {
  it('is 40 hex chars of an HMAC of the secret, and disabled without a strong secret', () => {
    const k = sheetFeedKey()!;
    expect(k).toMatch(/^[0-9a-f]{40}$/);
    expect(validSheetKey(k)).toBe(true);
    expect(validSheetKey(k.slice(0, 39))).toBe(false);
    expect(validSheetKey(null)).toBe(false);
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    process.env.CRON_SECRET = 'short';
    try {
      expect(sheetFeedKey()).toBeNull();
      expect(validSheetKey('')).toBe(false);
    } finally { process.env.CRON_SECRET = SECRET; }
  });
});

describe('GET /api/sheet/[feed]', () => {
  it('404s on a missing or wrong key, and on an unknown feed', async () => {
    const k = sheetFeedKey()!;
    expect((await call('creators.csv')).status).toBe(404);
    expect((await call('creators.csv', '')).status).toBe(404);
    expect((await call('creators.csv', 'f'.repeat(40))).status).toBe(404);
    expect((await call('daily.csv', k.toUpperCase())).status).toBe(404);
    expect((await call('payouts.csv', k)).status).toBe(404);
  });

  it('creators.csv: 23 columns, no header, latest backup, demo excluded, injection-safe text, numeric money', async () => {
    const res = await call('creators.csv', sheetFeedKey());
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    const text = await res.text();
    const rows = parseCsv(text);
    expect(CREATORS_COLUMNS.length).toBe(23);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.length).toBe(23);
    expect(rows.some((r) => r[0] === 'Creator')).toBe(false); // no header row
    expect(rows.some((r) => r[2] === 'demo@example.com' || r[0] === 'Demo Creator')).toBe(false);
    const r = rows.find((x) => x[0].includes('HYPERLINK'))!;
    expect(r[0]).toBe(`'=HYPERLINK("http://evil.example")`);
    expect(r[1]).toBe(`'@SUM(1,2)`);
    expect(r[3]).toBe(`'+1 555 201 3344`);
    expect(r[4]).toBe('TikTok');
    expect(r[5]).toBe('TikTok: @ana, "money"');
    expect(r[8]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Money: plain 2-place decimals, negatives stay numeric (no apostrophe).
    expect(r[9]).toBe('-12.50');
    expect(r.slice(10, 13)).toEqual(['210.00', '70.00', '280.00']); // MTD 3 x 70, last month 70, lifetime 4 x 70
    expect(r[13]).toBe('210.00'); // pending
    expect(r[14]).toBe('70.00'); // owed: approved, unpaid
    expect(r[15]).toBe('0.00');
    for (const i of [9, 10, 11, 12, 13, 14, 15, 20]) expect(r[i]).toMatch(MONEY);
    expect(r.slice(16, 20)).toEqual(['0', '4', '3', '4']); // clicks are real-time (2026): none in May 2031
    expect(r[20]).toBe('70.00'); // 280 / 4 clicks
    expect(r[21]).toBe('2031-05-30');
    expect(r[22]).toBe('2031-05-15 12:00');
    expect(text.endsWith('\r\n')).toBe(true);
  });

  it('daily.csv: 10 columns, no header, one row per creator per nightly backup, newest first', async () => {
    const res = await call('daily.csv', sheetFeedKey());
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    const rows = parseCsv(await res.text());
    expect(DAILY_COLUMNS.length).toBe(10);
    for (const r of rows) expect(r.length).toBe(10);
    expect(rows.some((r) => r[0] === 'Date')).toBe(false);
    expect(rows.some((r) => r[2] === 'demo@example.com')).toBe(false);
    const mine = rows.filter((x) => x[1].includes('HYPERLINK'));
    expect(mine.map((x) => x[0])).toEqual(['2031-05-15', '2031-05-14']);
    const [today, yday] = mine;
    expect(today[1]).toBe(`'=HYPERLINK("http://evil.example")`);
    expect(today.slice(3, 6)).toEqual(['-12.50', '210.00', '280.00']);
    expect(today[6]).toBe('0'); // clicks are real-time (2026), not on 2031-05-15
    expect(today[7]).toBe('1'); // 10:00 PDT sale; stored conversions_today
    expect(today[8]).toBe('70.00');
    expect(today[9]).toBe('2031-05-15 12:00');
    // Older backup without conversions_today: recomputed from the ledger (05-14 10:00 PDT only; 05-13 23:30 PDT is the day before).
    expect(yday.slice(3, 6)).toEqual(['70.00', '140.00', '210.00']);
    expect(yday[7]).toBe('1');
    expect(yday[9]).toBe('2031-05-14 12:00');
    for (const x of rows) for (const i of [3, 4, 5, 8]) expect(x[i]).toMatch(MONEY);
    // Newest first across all rows.
    const dates = rows.map((x) => x[0]);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});
