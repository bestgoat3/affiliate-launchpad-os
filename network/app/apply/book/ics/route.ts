import { NextResponse, type NextRequest } from 'next/server';
import { one } from '@/lib/db';
import { liveBooking, getBookingSettings, invitePayload } from '@/lib/booking/service';

// The applicant's own copy of the call as a downloadable .ics (authorized by the application's resume token).
export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') ?? '';
  const app = t.length >= 16 ? await one(`select * from applications where resume_token=$1`, [t]) : null;
  const b = app ? await liveBooking(app.id) : null;
  if (!app || !b) return new NextResponse('Not found', { status: 404 });
  const { ics } = await invitePayload(app, b, await getBookingSettings(), 'PUBLISH', false);
  return new NextResponse(ics, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="call.ics"', 'cache-control': 'no-store' } });
}
