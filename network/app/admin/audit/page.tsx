import { q } from '@/lib/db';
import { AdminHead, EmptyState } from '@/components/admin/kit';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Audit log' };

// "sync.dismiss_failed" -> "Sync: dismiss failed"
const action = (a: string) => { const [area, ...rest] = String(a ?? '').split('.'); const t = (s: string) => s.replace(/_/g, ' '); return rest.length ? `${t(area)[0]?.toUpperCase() ?? ''}${t(area).slice(1)}: ${t(rest.join(' '))}` : t(area); };
// {"range":"month","format":"csv"} -> "range month · format csv"
const detail = (d: any): string => {
  if (d == null) return '';
  if (typeof d !== 'object') return String(d);
  return Object.entries(d).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k.replace(/_/g, ' ')} ${typeof v === 'object' ? detail(v) : String(v)}`).join(' · ');
};

export default async function Audit() {
  const rows = await q(`select * from audit_log order by at desc limit 300`);
  return (
    <>
      <AdminHead title="Audit log" sub="Every admin action, newest first." />
      <div className="card overflow-x-auto">{rows.length ? <table className="table"><thead><tr><th>Action</th><th>Who</th><th>When</th><th>About</th><th>Details</th></tr></thead>
        <tbody>{rows.map((r: any) => <tr key={r.id}><td className="text-sm font-medium">{action(r.action)}</td><td className="text-sm">{r.actor_email}</td><td className="whitespace-nowrap text-xs text-muted">{new Date(r.at).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' PT'}</td><td className="max-w-[160px] truncate text-xs">{r.target}</td><td className="max-w-md truncate text-xs text-muted" title={detail(r.detail)}>{detail(r.detail)}</td></tr>)}</tbody></table>
        : <EmptyState icon="audit" title="Nothing yet" body="Every change you or your team make shows up here." />}</div>
    </>
  );
}
