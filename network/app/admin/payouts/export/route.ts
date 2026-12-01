import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { currentUser } from '@/lib/auth';

const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };

export async function GET() {
  const u = await currentUser();
  if (!u || (u.role !== 'owner' && u.role !== 'admin')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const rows = await q(`select p.display_name, p.email, p.slug, coalesce(sum(l.net_cents) filter (where l.status='approved' and l.payout_id is null),0)::int owed_cents
    from partners p join posted_ledger l on l.partner_id=p.id where not p.is_demo group by p.id having coalesce(sum(l.net_cents) filter (where l.status='approved' and l.payout_id is null),0) > 0 order by 4 desc`);
  const csv = ['partner,email,slug,amount_usd', ...rows.map((r) => [r.display_name, r.email, r.slug, (r.owed_cents / 100).toFixed(2)].map(cell).join(','))].join('\n');
  return new NextResponse(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="payouts-owed-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
