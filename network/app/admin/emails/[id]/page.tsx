import Link from '@/components/AppLink';
import { notFound } from 'next/navigation';
import { one } from '@/lib/db';
import { AdminHead, TableWrap, Avatar, Banner } from '@/components/admin/kit';

export const dynamic = 'force-dynamic';
export default async function EmailPreview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const e = await one(`select * from emails where id=$1`, [id]);
  if (!e) notFound();
  return (
    <>
      <AdminHead title={e.subject} sub={`To ${e.to_email} · ${String(e.template ?? '').replace(/_/g, ' ')} · ${e.status === 'logged' ? 'saved, not sent' : e.status}`} right={<Link href="/admin/emails" className="btn-ghost btn-sm">Back</Link>} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[390px_1fr]">
        <div><div className="label mb-2">Mobile</div><iframe title="Mobile preview" sandbox="" srcDoc={e.html} className="h-[720px] w-full max-w-[390px] rounded-xl2 border border-line/10 bg-white" /></div>
        <div className="hidden lg:block"><div className="label mb-2">Desktop</div><iframe title="Desktop preview" sandbox="" srcDoc={e.html} className="h-[720px] w-full rounded-xl2 border border-line/10 bg-white" /></div>
      </div>
    </>
  );
}
