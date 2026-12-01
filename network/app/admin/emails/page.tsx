import Link from 'next/link';
import { q } from '@/lib/db';
import { PageHead, Pill, Field } from '@/components/ui';
import { Tabs } from '@/components/Shell';
import { saveTemplate, sendTestEmail } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Emails' };

export default async function Emails({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tab = sp.tab === 'templates' ? 'templates' : 'log';
  const log = tab === 'log' ? await q(`select id, to_email, template, subject, status, error, created_at from emails order by created_at desc limit 200`) : [];
  const templates = tab === 'templates' ? await q(`select * from email_templates order by key`) : [];
  return (
    <>
      <PageHead title="Emails" sub={process.env.RESEND_API_KEY ? 'Sending through Resend.' : 'No RESEND_API_KEY set: emails are logged here instead of sent. Open any to preview it.'} />
      {sp.tested && <p className="mb-4 rounded-xl bg-aqua/50 px-4 py-2 text-sm">Test of “{sp.tested}” sent to you.</p>}
      {sp.saved && <p className="mb-4 rounded-xl bg-aqua/50 px-4 py-2 text-sm">Template “{sp.saved}” saved.</p>}
      <Tabs items={[['log', 'Send log'], ['templates', 'Templates']]} current={tab} />
      {tab === 'log' ? (
        <div className="card overflow-x-auto"><table className="table"><thead><tr><th>When</th><th>To</th><th>Template</th><th>Subject</th><th>Status</th></tr></thead>
          <tbody>{log.map((e: any) => <tr key={e.id}><td className="whitespace-nowrap text-xs">{new Date(e.created_at).toLocaleString('en-US')}</td><td className="text-sm">{e.to_email}</td><td className="text-xs">{e.template}</td><td><Link className="hover:text-uv" href={`/admin/emails/${e.id}`}>{e.subject}</Link></td><td><Pill tone={e.status === 'sent' ? 'good' : e.status === 'failed' ? 'bad' : 'neutral'}>{e.status}</Pill></td></tr>)}</tbody></table></div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {templates.map((t: any) => (
            <form key={t.key} action={saveTemplate} className="card space-y-3">
              <input type="hidden" name="key" value={t.key} />
              <div className="flex items-center justify-between"><code className="text-sm font-semibold">{t.key}</code><button formAction={sendTestEmail} className="text-xs text-uv">Send me a test</button></div>
              <Field label="Subject"><input name="subject" className="input" defaultValue={t.subject} /></Field>
              <Field label="Body" hint="{{name}}, {{brand}} etc. A line [button: Label | {{url}}] becomes a button."><textarea name="body" className="input min-h-[140px] py-2 font-mono text-xs" defaultValue={t.body} /></Field>
              <button className="btn-dark btn-sm">Save</button>
            </form>
          ))}
        </div>
      )}
    </>
  );
}
