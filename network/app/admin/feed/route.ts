import { NextResponse, type NextRequest } from 'next/server';
import { currentUser, sessionMfaOk } from '@/lib/auth';
import { activity, syncHealth } from '@/lib/admin-data';

export const dynamic = 'force-dynamic';

/** Live admin activity (owner/admin with 2FA only). ?since=<ISO> returns only newer events. */
export async function GET(req: NextRequest) {
  const u = await currentUser();
  if (!u || (u.role !== 'owner' && u.role !== 'admin') || !(await sessionMfaOk())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const demo = req.nextUrl.searchParams.get('demo') === '1';
  const since = Date.parse(req.nextUrl.searchParams.get('since') ?? '');
  const [rows, h] = await Promise.all([activity(demo, 25), syncHealth()]);
  const items = rows
    .filter((r: any) => Number.isNaN(since) || new Date(r.at).getTime() > since)
    .map((r: any) => ({ kind: r.kind, at: new Date(r.at).toISOString(), partner: r.partner, offer: r.offer, detail: r.detail, amount: r.amount == null ? null : Number(r.amount) }));
  return NextResponse.json({ items, sync: { last: h?.last_sync ?? null, openFlags: h?.open_flags ?? 0 }, now: new Date().toISOString() }, { headers: { 'cache-control': 'no-store' } });
}
