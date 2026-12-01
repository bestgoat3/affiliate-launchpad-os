import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin, audit } from '@/lib/auth';
import { creatorRecord, recordToCsv } from '@/lib/creator-answers';

export const dynamic = 'force-dynamic';

/** Owner/admin only (password + two-factor): download everything a creator has submitted. */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  const sp = req.nextUrl.searchParams;
  const id = (k: string) => { const x = sp.get(k) ?? ''; return /^[0-9a-f-]{36}$/.test(x) ? x : undefined; };
  const r = await creatorRecord({ partnerId: id('partner'), applicationId: id('application') });
  if (!r) return NextResponse.json({ error: 'not found' }, { status: 404 });
  await audit(admin, 'answers.export', r.email, { format: sp.get('format') });
  const base = `answers-${r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'creator'}`;
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (sp.get('format') === 'csv') {
    return new NextResponse(recordToCsv(r), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${base}.csv"` } });
  }
  return new NextResponse(JSON.stringify(r, null, 2), { headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${base}.json"` } });
}
