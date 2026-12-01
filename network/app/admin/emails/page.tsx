import Link from '@/components/AppLink';
import { q } from '@/lib/db';
import { Pill, Field } from '@/components/ui';
import { AdminHead, TableWrap, Avatar, Banner } from '@/components/admin/kit';
import { Tabs } from '@/components/Shell';
import { saveTemplate, sendTestEmail } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Emails' };

// "application_received" -> "Application received"
const nice = (k: string) => { const t = String(k ?? '').replace(/_/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : '—'; };

export default async function Emails({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tab = sp.tab === 'templates' ? 'templates' : 'log';
  const log = tab === 'log' ? await q(`select id, to_email, template, subject, status, error, created_at from emails order by created_at desc limit 200`) : [];
  const templates = tab === 'templates' ? await q(`select * from email_templates order by key`) : [];
  return (
    <>
      <AdminHead title="Emails" sub={process.env.RESEND_API_KEY ? 'Emails are being sent. Open any to see exactly what the person received.' : 'Email sending isn\'t switched on yet, so emails are saved here instead of sent. Open any to preview it.'} />
      {sp.tested && <Banner tone="good">Test of “{sp.tested}” sent to you.</Banner>}
      {sp.saved && <Banner tone="good">Template “{sp.saved}” saved.</Banner>}
      <Tabs items={[['log', 'Send log'], ['templates', 'Templates']]} current={tab} />
      {tab === 'log' ? (
        <div className="card overflow-x-auto"><table className="table"><thead><tr><th>Subject</th><th>To</th><th>Status</th><th>When</th><th>Type</th></tr></thead>
          <tbody>{log.map((e: any) => <tr key={e.id}><td className="max-w-[16rem] truncate sm:max-w-md"><Link className="font-medium hover:text-uv" href={`/admin/emails/${e.id}`}>{e.subject}</Link></td><td className="text-sm">{e.to_email}</td><td><Pill tone={e.status === 'sent' ? 'good' : e.status === 'failed' ? 'bad' : 'neutral'}>{e.status === 'logged' ? 'saved' : e.status}</Pill></td><td className="whitespace-nowrap text-xs text-muted">{new Date(e.created_at).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' PT'}</td><td className="text-xs text-muted">{nice(e.template)}</td></tr>)}</tbody></table></div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {templates.map((t: any) => (
            <form key={t.key} action={saveTemplate} className="card space-y-3">
              <input type="hidden" name="key" value={t.key} />
              <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold">{nice(t.key)}</h2><button formAction={sendTestEmail} className="text-xs text-uv">Send me a test</button></div>
              <Field label="Subject"><input name="subject" className="input" defaultValue={t.subject} /></Field>
              <Field label="Body" hint="{{name}} and {{brand}} fill in automatically. A line like [button: Label | {{url}}] becomes a button."><textarea name="body" className="input min-h-[140px] py-2 font-mono text-xs" defaultValue={t.body} /></Field>
              <button className="btn-dark btn-sm">Save</button>
            </form>
          ))}
        </div>
      )}
    </>
  );
}
