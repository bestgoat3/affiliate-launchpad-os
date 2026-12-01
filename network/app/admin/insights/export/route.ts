import { NextResponse, type NextRequest } from 'next/server';
import { currentUser, sessionMfaOk, audit } from '@/lib/auth';
import { networkInsights, brandSafe, metricsCsv } from '@/lib/insights';

export const dynamic = 'force-dynamic';

/**
 * Aggregated metrics export (owner/admin with 2FA). ?format=csv|json&range=month&scope=brand|internal
 * "brand" (default) is the shareable projection; "internal" adds money and creator names for the owner only.
 */
export async function GET(req: NextRequest) {
  const u = await currentUser();
  if (!u || (u.role !== 'owner' && u.role !== 'admin') || !(await sessionMfaOk())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const range = sp.get('range') ?? 'month';
  const ins = await networkInsights(range, sp.get('demo') === '1', sp.get('from') ?? undefined, sp.get('to') ?? undefined);
  const scope = sp.get('scope') === 'internal' ? 'internal' : 'brand';
  const data = scope === 'internal' ? ins : brandSafe(ins, { topCreators: sp.get('top') === '1' });
  await audit(u, 'insights.export', scope, { range, format: sp.get('format') ?? 'json' });
  const name = `noblevant-${scope}-${ins.range.key}-${new Date().toISOString().slice(0, 10)}`;
  if (sp.get('format') === 'csv') {
    return new NextResponse(metricsCsv(data), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}.csv"`, 'cache-control': 'no-store' } });
  }
  return new NextResponse(JSON.stringify(data, null, 2), { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="${name}.json"`, 'cache-control': 'no-store' } });
}
