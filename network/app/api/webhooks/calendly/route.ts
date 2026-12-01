import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { handleBooking } from '@/lib/vetting';

export const dynamic = 'force-dynamic';

// Calendly signs with header: Calendly-Webhook-Signature: t=TIMESTAMP,v1=HMAC_SHA256(t + '.' + body)
function verify(body: string, header: string | null, key: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  const want = crypto.createHmac('sha256', key).update(`${parts.t}.${body}`).digest('hex');
  return want.length === parts.v1.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(parts.v1));
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  const key = process.env.CALENDLY_WEBHOOK_SIGNING_KEY;
  if (key && !verify(body, req.headers.get('calendly-webhook-signature'), key)) return NextResponse.json({ ok: false }, { status: 401 });
  if (!key && process.env.NODE_ENV === 'production') return NextResponse.json({ ok: false, error: 'signing key not configured' }, { status: 503 });
  let j: any;
  try { j = JSON.parse(body); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const p = j.payload ?? {};
  const appId = p.tracking?.utm_content && /^[0-9a-f-]{36}$/.test(p.tracking.utm_content) ? p.tracking.utm_content : null;
  const id = await handleBooking({ event: j.event, email: p.email ?? p.invitee?.email ?? '', startTime: p.scheduled_event?.start_time, eventUri: p.event ?? p.scheduled_event?.uri, appId });
  return NextResponse.json({ ok: true, application: id });
}
