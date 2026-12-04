import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { runJob, tick, laParts } from '@/lib/scheduler';

export const dynamic = 'force-dynamic';

// Optional external trigger (the in-process scheduler already runs everything). Same claim/lock as the
// scheduler, so calling this never double-runs a period. GET /api/cron?job=hourly|daily|due  Authorization: Bearer CRON_SECRET
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(req.headers.get('authorization') ?? ''), want = Buffer.from(`Bearer ${secret ?? ''}`);
  if (!secret || secret.length < 16 || got.length !== want.length || !crypto.timingSafeEqual(got, want)) return NextResponse.json({ ok: false }, { status: 401 });
  const job = req.nextUrl.searchParams.get('job') ?? 'due';
  if (job === 'due') return NextResponse.json({ ok: true, job, out: await tick(new Date(), 'cron') });
  const t = laParts();
  const kind = job === 'daily' ? 'daily' : 'hourly';
  const period = kind === 'daily' ? t.date : `${t.date}T${String(t.hour).padStart(2, '0')}`;
  const r = await runJob(kind, period, 'cron');
  return NextResponse.json({ ok: !r.error, job: kind, period, ...r }, { status: r.error ? 500 : 200 });
}
