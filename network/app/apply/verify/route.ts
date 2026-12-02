import { absUrl } from '@/lib/abs-url';
import { NextResponse, type NextRequest } from 'next/server';
import { one, q } from '@/lib/db';
import { sha256 } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') ?? '';
  const v = req.nextUrl.searchParams.get('v') ?? '';
  const a = await one(`select id, answers, stage from applications where resume_token=$1`, [t]);
  if (a && a.answers?.verify_hash && a.answers.verify_hash === sha256(v)) {
    await q(`update applications set answers = (answers - 'verify_hash') || jsonb_build_object('email_verified_at', now()) where id=$1`, [a.id]);
    const tok = encodeURIComponent(t);
    // Submitted but not yet booked: send them to the booking page, not a dead-end confirmation.
    const dest = a.stage === 'started' ? `/apply?t=${tok}&step=2`
      : ['applied', 'auto_scored', 'info_requested'].includes(a.stage) ? `/apply/book?t=${tok}`
      : `/apply/booked?t=${tok}&verified=1`;
    return NextResponse.redirect(absUrl(dest, req));
  }
  return NextResponse.redirect(absUrl('/apply?error=expired', req));
}
