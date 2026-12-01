import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { ingestConversion, upsertNetworkAmount, type ConvStatus } from '@/lib/ledger';
import { parseDollars } from '@/lib/money';
import { q } from '@/lib/db';
import { rateLimit } from '@/lib/ratelimit';
import { clientIp } from '@/lib/redirect';

export const dynamic = 'force-dynamic';

// Network "paid" means the network paid us, not that we paid the partner: it maps to approved.
// Only recordPayout (an actual payout) ever marks partner money as paid.
const STATUS: Record<string, ConvStatus> = {
  pending: 'pending', approved: 'approved', approve: 'approved', confirmed: 'approved', paid: 'approved',
  reversed: 'reversed', rejected: 'reversed', declined: 'reversed', chargeback: 'reversed', '0': 'pending', '1': 'approved', '2': 'reversed',
};

function safeEq(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Server-to-server postback from AdsByMoney (Event Postbacks -> Payable Event, scope Global, GET or POST).
 * Recommended template (see Admin -> Sync health -> Setup):
 *   {APP_URL}/api/postback?token=SECRET&click_id={s1}&partner={s2}&sub={s3}&txid={transaction_id}&amount={amount}&event_time={event_time}&cu={content_unit_name}
 * Token can also be sent as header "Authorization: Bearer SECRET".
 * AdsByMoney has no status macro and may post the same transaction several times; {amount} is the latest total.
 * A request with an explicit `status` param uses the generic status flow instead.
 */
async function handle(req: NextRequest, params: URLSearchParams) {
  const ip = clientIp(req);
  if (!rateLimit(`pb:${ip}`, 600, 60_000)) return NextResponse.json({ ok: false, error: 'rate limited' }, { status: 429 });
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const token = params.get('token') ?? (bearer || req.headers.get('x-postback-token') || '');
  const secret = process.env.POSTBACK_TOKEN ?? '';
  if (!secret || !safeEq(token, secret)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const allowIps = (process.env.POSTBACK_ALLOWED_IPS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (allowIps.length && !allowIps.includes(ip)) return NextResponse.json({ ok: false, error: 'ip not allowed' }, { status: 403 });

  // Ignore unfilled macros like "{s1}".
  const g = (...keys: string[]) => keys.map((k) => params.get(k)).find((v) => v != null && v !== '' && !/^\{.*\}$/.test(v!)) ?? null;
  const clickId = g('click_id', 's1', 'clickid', 'subid', 'sub1', 'aff_sub');
  const txid = g('txid', 'transaction_id', 'conversion_id', 'tid');
  const AMOUNT_KEYS = ['amount', 'payout', 'revenue', 'commission'];
  const amountRaw = g(...AMOUNT_KEYS);
  const amountParam = AMOUNT_KEYS.some((k) => params.has(k));
  const statusRaw = g('status');
  const partnerSlug = g('partner', 's2');
  const subSlug = g('sub', 's3');
  const contentUnit = g('cu', 'content_unit');
  const evt = g('event_time');
  const occurredAt = evt && /^\d{9,11}$/.test(evt) ? new Date(Number(evt) * 1000) : undefined;
  let amountCents: number | null = null;
  if (amountRaw) { try { amountCents = parseDollars(amountRaw); } catch { amountCents = null; } }
  // The network's "Test postback" button sends its macros unfilled ({amount}, {s1}): acknowledge it, record nothing.
  const macro = (k: string) => /^\{.*\}$/.test(params.get(k) ?? '');
  if (['amount', 'click_id', 's1', 'txid', 'transaction_id'].some((k) => params.has(k)) && ['amount', 'payout', 'revenue', 'click_id', 's1'].filter((k) => params.has(k)).every(macro)) {
    return NextResponse.json({ ok: true, test: true, note: 'Test postback received (macros unfilled). Nothing recorded.' });
  }
  // A self-test transaction id ("selftest-...") is a connection check, never a real sale.
  if (/^selftest/i.test(params.get('txid') ?? params.get('transaction_id') ?? '')) {
    return NextResponse.json({ ok: true, test: true, note: 'Test postback received. Nothing recorded.' });
  }
  const raw = Object.fromEntries(Array.from(params.entries()).filter(([k]) => k !== 'token'));
  const run = (await q(`insert into sync_runs(kind, status, detail) values ('postback','running',$1) returning id`, [JSON.stringify(raw)]))[0];
  // An amount param that is empty, an unfilled macro or not a dollar amount (abc, 700.005) must never fall back to the
  // offer's stored (estimated) payout. The offer default is used only with an explicit status and no amount param at all.
  const reject = async (error: string) => {
    await q(`update sync_runs set status='failed', finished_at=now(), detail = detail || $2 where id=$1`, [run.id, JSON.stringify({ error })]);
    return NextResponse.json({ ok: false, error }, { status: 400 });
  };
  if (amountParam && amountCents == null) return reject('bad or missing amount');
  if (!amountParam && !statusRaw) return reject('missing amount');
  try {
    let r: any;
    if (!statusRaw && txid && amountCents != null) {
      r = await upsertNetworkAmount({ source: 'postback', txid, clickId, partnerSlug, subSlug, contentUnit, amountCents, occurredAt, raw });
    } else {
      const status = STATUS[(statusRaw ?? 'pending').toLowerCase()] ?? 'pending';
      r = await ingestConversion({ source: 'postback', clickId, partnerSlug, subSlug, contentUnit, externalId: txid, status, grossCents: amountCents != null ? Math.max(0, amountCents) : null, occurredAt, raw });
    }
    await q(`update sync_runs set status=$2, finished_at=now(), detail = detail || $3 where id=$1`, [run.id, r.conversionId ? 'ok' : 'skipped', JSON.stringify(r)]);
    return NextResponse.json({ ok: true, ...r });
  } catch (e: any) {
    await q(`update sync_runs set status='failed', finished_at=now(), detail = detail || $2 where id=$1`, [run.id, JSON.stringify({ error: String(e?.message ?? e) })]);
    return NextResponse.json({ ok: false, error: 'ingest failed' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) { return handle(req, req.nextUrl.searchParams); }
export async function POST(req: NextRequest) {
  const params = new URLSearchParams(req.nextUrl.searchParams);
  const ct = req.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) {
    const body = await req.json().catch(() => ({}));
    for (const [k, v] of Object.entries(body ?? {})) if (v != null) params.set(k, String(v));
  } else if (ct.includes('form')) {
    const f = await req.formData();
    for (const [k, v] of f.entries()) params.set(k, String(v));
  }
  return handle(req, params);
}
