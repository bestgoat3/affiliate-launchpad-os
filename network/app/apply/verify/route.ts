import { NextResponse, type NextRequest } from 'next/server';
import { one, q } from '@/lib/db';
import { sha256 } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') ?? '';
  const v = req.nextUrl.searchParams.get('v') ?? '';
  const a = await one(`select id, answers, stage from applications where resume_token=$1`, [t]);
  if (a && a.answers?.verify_hash && a.answers.verify_hash === sha256(v)) {
    await q(`update applications set answers = (answers - 'verify_hash') || jsonb_build_object('email_verified_at', now()) where id=$1`, [a.id]);
    return NextResponse.redirect(new URL(a.stage === 'started' ? `/apply?t=${t}&step=2` : '/apply/booked?verified=1', req.url));
  }
  return NextResponse.redirect(new URL('/apply?error=expired', req.url));
}
