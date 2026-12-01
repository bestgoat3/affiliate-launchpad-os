import { NextResponse, type NextRequest } from 'next/server';
import { adminForRoute, audit } from '@/lib/auth';
import { phoneListCsv, segmentSchema } from '@/lib/broadcast';

export const dynamic = 'force-dynamic';

// GET /admin/broadcast/phones?segment=all_active|onboarding|tier|platform|inactive_14d[&tier=..][&platform=..]
// Phone list for texting outside the app when Twilio is not configured: SMS opted-in partners only. Owner/admin with 2FA; audited.
export async function GET(req: NextRequest) {
  const u = await adminForRoute();
  if (!u) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const sp = req.nextUrl.searchParams;
  const kind = sp.get('segment') ?? 'all_active';
  const seg = segmentSchema.safeParse(kind === 'tier' ? { kind, tier: sp.get('tier') ?? '' } : kind === 'platform' ? { kind, platform: sp.get('platform') ?? '' } : { kind });
  if (!seg.success) return NextResponse.json({ error: 'bad segment' }, { status: 400 });
  const csv = await phoneListCsv(seg.data);
  await audit(u, 'broadcast.phone_export', kind, { rows: csv.split('\r\n').length - 2 });
  return new NextResponse(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="partner-phones-${new Date().toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store' } });
}
