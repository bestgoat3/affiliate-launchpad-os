import { NextResponse, type NextRequest } from 'next/server';
import { runHourly, runDaily } from '@/lib/jobs';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Vercel Cron: GET /api/cron?job=hourly|daily with Authorization: Bearer CRON_SECRET
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ ok: false }, { status: 401 });
  const job = req.nextUrl.searchParams.get('job') ?? 'hourly';
  const run = (await q(`insert into sync_runs(kind) values ($1) returning id`, [`cron_${job}`]))[0];
  try {
    const out = job === 'daily' ? await runDaily() : await runHourly();
    await q(`update sync_runs set status='ok', finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify(out)]);
    return NextResponse.json({ ok: true, job, out });
  } catch (e: any) {
    await q(`update sync_runs set status='failed', finished_at=now(), detail=$2 where id=$1`, [run.id, JSON.stringify({ error: String(e?.message ?? e) })]);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
