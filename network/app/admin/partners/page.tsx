import Link from 'next/link';
import { q } from '@/lib/db';
import { PageHead, Pill, Empty } from '@/components/ui';
import { fmt } from '@/lib/money';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Partners' };

export default async function Partners({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const rows = await q(`select p.id, p.display_name, p.email, p.status, p.cut_bps, p.tier, p.is_demo, p.compliance_status, p.last_click_at,
      coalesce(sum(l.net_cents) filter (where l.status <> 'reversed'),0)::int net, coalesce(sum(l.platform_cents) filter (where l.status <> 'reversed'),0)::int profit,
      (select count(*)::int from fraud_flags f where f.partner_id=p.id and f.status='open') flags
    from partners p left join posted_ledger l on l.partner_id=p.id where ($1 = '' or p.status=$1) and (p.is_demo = $2) group by p.id order by net desc`, [sp.status ?? '', sp.view === 'demo']);
  return (
    <>
      <PageHead title="Partners" sub="Click a partner for every link, click and conversion." right={<div className="flex gap-2 text-sm">{['', 'active', 'onboarding', 'paused', 'removed'].map((s) => <Link key={s} href={`?status=${s}${sp.view ? '&view=' + sp.view : ''}`} className={`chip ${(sp.status ?? '') === s ? 'bg-ink text-pearl' : ''}`}>{s || 'all'}</Link>)}<Link href={`?view=${sp.view === 'demo' ? 'real' : 'demo'}`} className="chip">{sp.view === 'demo' ? 'Show real' : 'Show demo'}</Link></div>} />
      <div className="card overflow-x-auto">
        {rows.length ? <table className="table"><thead><tr><th>Partner</th><th>Status</th><th>Cut</th><th>Tier</th><th>Compliance</th><th className="text-right">Net earned</th><th className="text-right">Your profit</th><th>Last click</th></tr></thead>
          <tbody>{rows.map((p: any) => <tr key={p.id}><td><Link href={`/admin/partners/${p.id}`} className="font-medium hover:text-uv">{p.display_name}</Link><div className="text-xs text-muted">{p.email}</div></td>
            <td><Pill tone={p.status === 'active' ? 'good' : p.status === 'paused' ? 'warn' : p.status === 'removed' ? 'bad' : 'uv'}>{p.status}</Pill></td><td className="num">{p.cut_bps / 100}%</td><td>{p.tier}</td>
            <td>{p.flags > 0 ? <Pill tone="bad">{p.flags} flags</Pill> : <span className="text-muted">{p.compliance_status}</span>}</td>
            <td className="num text-right">{fmt(p.net)}</td><td className="num text-right">{fmt(p.profit)}</td><td className="text-xs text-muted">{p.last_click_at ? new Date(p.last_click_at).toLocaleDateString('en-US') : '—'}</td></tr>)}</tbody></table>
          : <Empty title="No partners here" body="Approved creators show up once they set up their account." />}
      </div>
    </>
  );
}
