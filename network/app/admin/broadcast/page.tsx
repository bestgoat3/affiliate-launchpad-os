import { q, one } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { getSetting, type Tier } from '@/lib/settings';
import { PLATFORMS } from '@/lib/creator-profile';
import { smsEnabled, SMS_MAX } from '@/lib/sms';
import { SEGMENTS, audience, mergeVars, previewBroadcast, broadcastHistory, segmentLabel, segmentSchema, RATE_PER_MIN, SAMPLE_VARS } from '@/lib/broadcast';
import { Pill, Field } from '@/components/ui';
import { AdminHead, Panel, TableWrap, Banner, EmptyState } from '@/components/admin/kit';
import { saveBroadcast, sendBroadcastTest, sendBroadcast, cancelBroadcastAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Broadcast' };

const STARTER = `A quick update from the team\n\nHi {{name}}, you've earned {{month_net}} so far this month. Here is what is working best for creators right now.\n\n[button: Open your dashboard | {{app_url}}]\n\nQuestions? Just reply to this email.`;
const STATUS_TONE: Record<string, 'good' | 'bad' | 'neutral' | 'uv' | 'warn'> = { draft: 'neutral', queued: 'uv', done: 'good', cancelled: 'warn' };

export default async function Broadcast({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const id = /^[0-9a-f-]{36}$/i.test(sp.id ?? '') ? sp.id : null;
  const sms = smsEnabled();
  const [draft, tiers, partners, history] = await Promise.all([
    id ? one(`select * from broadcasts where id=$1`, [id]) : null,
    getSetting<Tier[]>('tiers'),
    q(`select id, display_name, status, tier from partners where not is_demo and status <> 'removed' order by display_name limit 2000`),
    broadcastHistory(30),
  ]);
  const seg: any = draft?.segment ?? { kind: 'all_active' };
  const editable = !draft || draft.status === 'draft';
  const recipients = draft ? await audience(segmentSchema.parse(draft.segment), draft.channel) : [];
  const first = recipients[0];
  const vars = first ? (await mergeVars([first.id])).get(first.id) ?? SAMPLE_VARS : SAMPLE_VARS;
  const preview = draft ? await previewBroadcast(draft as any, vars) : null;
  const stats: any = draft ? history.find((h: any) => h.id === draft.id) ?? await one(`select count(*) filter (where status='sent')::int delivered, count(*) filter (where status='failed')::int failed, count(*) filter (where status in ('queued','sending'))::int waiting, count(*) filter (where status='skipped')::int skipped from broadcast_recipients where broadcast_id=$1`, [draft.id]) : null;
  const phoneHref = `/admin/broadcast/phones?segment=${encodeURIComponent(seg.kind === 'custom' ? 'all_active' : seg.kind)}${seg.tier ? `&tier=${encodeURIComponent(seg.tier)}` : ''}${seg.platform ? `&platform=${encodeURIComponent(seg.platform)}` : ''}`;

  return (
    <>
      <AdminHead eyebrow="Command" title="Broadcast"
        sub={`Email${sms ? ' or text' : ''} a group of creators at once, in the same branded design as every other email. Blank lines start a new paragraph and a line like [button: Open dashboard | link] becomes a button. Type {{name}} for each creator's first name or {{month_net}} for what they've earned this month. Emails go out ${RATE_PER_MIN} a minute and nobody gets the same broadcast twice.`}
        right={!sms ? <a href={phoneHref} className="btn-ghost btn-sm">Download phone list (texts allowed)</a> : undefined} />
      {sp.error && <Banner tone="bad">{sp.error}</Banner>}
      {sp.tested && <Banner tone="good">Test sent to your inbox.</Banner>}
      {sp.queued && <Banner tone="good">Queued for {sp.queued} {Number(sp.queued) === 1 ? 'creator' : 'creators'}. Sending starts within a minute.</Banner>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title={draft ? (editable ? 'Edit draft' : 'Message') : 'Compose'} eyebrow={draft ? `Draft saved ${new Date(draft.created_at).toLocaleDateString('en-US')}` : 'Step 1'}>
          <form action={saveBroadcast} className="space-y-4">
            {draft && <input type="hidden" name="id" value={draft.id} />}
            <fieldset disabled={!editable} className="space-y-4">
              <Field label="Channel">
                <div className="flex gap-4 text-sm">
                  <label className="flex items-center gap-2"><input type="radio" name="channel" value="email" defaultChecked={(draft?.channel ?? 'email') === 'email'} className="accent-[#5B2EFF]" />Email</label>
                  <label className={`flex items-center gap-2 ${sms ? '' : 'opacity-50'}`}><input type="radio" name="channel" value="sms" disabled={!sms} defaultChecked={draft?.channel === 'sms'} className="accent-[#5B2EFF]" />Text message{!sms && ' (not set up yet)'}</label>
                </div>
              </Field>
              <Field label="Subject" hint="Email only. {{name}} and the other fill-ins work here too."><input name="subject" className="input" maxLength={200} defaultValue={draft?.subject ?? ''} placeholder="Your {{brand}} update" /></Field>
              <Field label="Message" hint={`For texts: plain words only, up to ${SMS_MAX} characters, sent only to creators who agreed to get texts.`}>
                <textarea name="body" className="input min-h-[220px] py-2 font-mono text-[13px]" maxLength={10000} defaultValue={draft?.body ?? STARTER} required />
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Audience"><select name="segment" className="input" defaultValue={seg.kind}>{SEGMENTS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>
                <Field label="Tier" hint="Used when Audience is By tier"><select name="tier" className="input" defaultValue={seg.tier ?? tiers[0]?.name}>{tiers.map((t) => <option key={t.name}>{t.name}</option>)}</select></Field>
                <Field label="Platform" hint="Used when Audience is By platform"><select name="platform" className="input" defaultValue={seg.platform ?? 'instagram'}>{PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></Field>
              </div>
              <details className="rounded-2xl border border-line/10 p-3" open={seg.kind === 'custom'}>
                <summary className="cursor-pointer text-sm font-medium">Custom pick ({partners.length} creators)</summary>
                <div className="mt-3 grid max-h-64 grid-cols-1 gap-1 overflow-y-auto text-sm sm:grid-cols-2">
                  {partners.map((p: any) => <label key={p.id} className="flex items-center gap-2"><input type="checkbox" name="ids" value={p.id} defaultChecked={seg.kind === 'custom' && seg.ids?.includes(p.id)} className="accent-[#5B2EFF]" /><span className="truncate">{p.display_name}</span><span className="text-xs text-muted">{p.status}</span></label>)}
                </div>
              </details>
            </fieldset>
            {editable && <button className="btn-dark btn-sm">{draft ? 'Save and preview' : 'Preview'}</button>}
          </form>
        </Panel>

        <Panel title="Preview" eyebrow={draft ? `${segmentLabel(draft.segment)} · ${recipients.length} ${recipients.length === 1 ? 'recipient' : 'recipients'}` : 'Step 2'}>
          {draft && preview ? (
            <div className="space-y-4">
              <p className="text-xs text-muted">Shown with {first ? <><b>{first.display_name}</b>&apos;s name and numbers filled in</> : 'a sample name and numbers filled in'}.</p>
              {draft.channel === 'email' ? (
                <>
                  <div className="text-sm"><span className="text-muted">Subject:</span> <b>{preview.subject}</b></div>
                  <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[460px] w-full rounded-xl2 border border-line/10 bg-white" />
                </>
              ) : (
                <div className="max-w-sm rounded-2xl bg-line/[.05] p-4 text-sm whitespace-pre-wrap">{preview.text}<div className="mt-2 text-right text-xs text-muted">{preview.text.length}/{SMS_MAX}</div></div>
              )}
              {stats && draft.status !== 'draft' && <p className="text-sm"><Pill tone={STATUS_TONE[draft.status] ?? 'neutral'}>{draft.status}</Pill> <span className="num">{stats.delivered}</span> delivered · <span className="num">{stats.failed}</span> failed · <span className="num">{stats.waiting}</span> waiting{stats.skipped ? <> · <span className="num">{stats.skipped}</span> skipped (no longer eligible)</> : null}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <form action={sendBroadcastTest}><input type="hidden" name="id" value={draft.id} /><button className="btn-ghost btn-sm">Send test to me</button></form>
                {(draft.status === 'draft' || draft.status === 'queued') && <form action={cancelBroadcastAction}><input type="hidden" name="id" value={draft.id} /><button className="btn-ghost btn-sm text-bad">{draft.status === 'draft' ? 'Discard' : 'Stop sending'}</button></form>}
              </div>
              {draft.status === 'draft' && (
                <form action={sendBroadcast} className="space-y-3 rounded-2xl border border-line/10 p-4">
                  <input type="hidden" name="id" value={draft.id} />
                  <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" className="mt-1 accent-[#5B2EFF]" />Send this {draft.channel === 'sms' ? 'text' : 'email'} to {recipients.length} {recipients.length === 1 ? 'creator' : 'creators'} now.</label>
                  <button className="btn-primary btn-sm" disabled={!recipients.length}>Send to {recipients.length}</button>
                </form>
              )}
            </div>
          ) : <EmptyState icon="emails" title="Write a message, pick an audience" body="Preview shows the real email with a creator's merge fields filled in. Send yourself a test before it goes out." />}
        </Panel>
      </div>

      <Panel title="History" className="mt-4" pad={false}>
        {history.length ? (
          <TableWrap>
            <table className="table text-sm">
              <thead><tr><th>Created</th><th>Channel</th><th>Subject</th><th>Audience</th><th>Status</th><th className="num">Delivered</th><th className="num">Failed</th><th className="num">Waiting</th></tr></thead>
              <tbody>{history.map((h: any) => (
                <tr key={h.id}>
                  <td className="whitespace-nowrap">{new Date(h.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td>
                  <td>{h.channel === 'sms' ? 'SMS' : 'Email'}</td>
                  <td><a href={`/admin/broadcast?id=${h.id}`} className="hover:text-uv">{h.channel === 'sms' ? h.body.slice(0, 60) : h.subject}</a></td>
                  <td className="text-muted">{segmentLabel(h.segment)}</td>
                  <td><Pill tone={STATUS_TONE[h.status] ?? 'neutral'}>{h.status}</Pill></td>
                  <td className="num">{h.delivered}</td><td className="num">{h.failed}</td><td className="num">{h.waiting}</td>
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
        ) : <div className="p-5"><p className="text-sm text-muted">No broadcasts yet.</p></div>}
      </Panel>
    </>
  );
}
