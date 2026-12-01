import { NextResponse, type NextRequest } from 'next/server';
import { one, q } from '@/lib/db';
import { setStage } from '@/lib/vetting';
import { sendEmail, alertOwner } from '@/lib/email';
import { rateLimit } from '@/lib/ratelimit';

const URI = /^https:\/\/api\.calendly\.com\/[a-z_]+\/[A-Za-z0-9-]+(\/invitees\/[A-Za-z0-9-]+)?$/;

/** Booking confirmation from the Calendly embed (no paid webhook needed). Authorized by the application's resume token. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !rateLimit(`booked:${id}`, 5, 3600_000)) return NextResponse.json({ ok: false }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const app = await one(`select * from applications where id=$1 and resume_token=$2`, [id, String(body.token ?? '')]);
  if (!app) return NextResponse.json({ ok: false }, { status: 404 });
  const eventUri = URI.test(body.event_uri ?? '') ? body.event_uri : null;
  const inviteeUri = URI.test(body.invitee_uri ?? '') ? body.invitee_uri : null;
  // Optional: with a Calendly API token we can read the start time (enables 24h/1h reminders).
  let start: string | null = null;
  // Google Calendar booking pages expose no event: the applicant confirms the time they picked (must be in the next 60 days).
  const t = Date.parse(String(body.start_time ?? ''));
  if (!Number.isNaN(t) && t > Date.now() - 3600_000 && t < Date.now() + 60 * 86400_000) start = new Date(t).toISOString();
  if (!start && eventUri && process.env.CALENDLY_API_TOKEN) {
    try {
      const r = await fetch(eventUri, { headers: { authorization: `Bearer ${process.env.CALENDLY_API_TOKEN}` } });
      start = (await r.json())?.resource?.start_time ?? null;
    } catch { start = null; }
  }
  await q(`update applications set call_event_uri=$2, call_at=coalesce($3::timestamptz, call_at), answers = answers || jsonb_build_object('calendly_invitee_uri', $4::text), updated_at=now() where id=$1`, [id, eventUri, start, inviteeUri]);
  if (['applied', 'auto_scored', 'info_requested', 'started'].includes(app.stage)) {
    await setStage(id, 'call_booked', eventUri ? 'calendly-embed' : 'applicant-confirmed');
    const when = start ? new Date(start).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }) + ' PT' : 'the time you picked';
    await sendEmail('booking_confirmed', app.email, { name: app.name, call_time: when }, id);
    await alertOwner(`Call booked: ${app.name}`, `${app.name} booked a call (${when}). Score ${app.score ?? '-'}.`);
  }
  return NextResponse.json({ ok: true });
}
