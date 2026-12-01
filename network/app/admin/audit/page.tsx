import { q } from '@/lib/db';
import { AdminHead, TableWrap, Avatar, Banner } from '@/components/admin/kit';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Audit log' };
export default async function Audit() {
  const rows = await q(`select * from audit_log order by at desc limit 300`);
  return (
    <>
      <AdminHead title="Audit log" sub="Every admin action, newest first." />
      <div className="card overflow-x-auto"><table className="table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
        <tbody>{rows.map((r: any) => <tr key={r.id}><td className="whitespace-nowrap text-xs">{new Date(r.at).toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }) + ' PT'}</td><td className="text-sm">{r.actor_email}</td><td><code className="text-xs">{r.action}</code></td><td className="max-w-[160px] truncate text-xs">{r.target}</td><td className="max-w-md truncate text-xs text-muted">{JSON.stringify(r.detail)}</td></tr>)}</tbody></table></div>
    </>
  );
}
