import Link from '@/components/AppLink';
import { notFound } from 'next/navigation';
import { q, one } from '@/lib/db';
import { getSetting, cohortStatus } from '@/lib/settings';
import { Pill, Field } from '@/components/ui';
import { AdminHead, TableWrap, Avatar, Banner } from '@/components/admin/kit';
import AnswersPanel from '@/components/AnswersPanel';
import { Tabs } from '@/components/Shell';
import { creatorRecord } from '@/lib/creator-answers';
import { decideApplication, saveApplicationNotes, decideApprove, decideWaitlist, decideDecline, decideInfo, decideCallDone, bookingOutcome } from '../../actions';
import { getBookingSettings } from '@/lib/booking/service';
import { fmtInTz } from '@/lib/booking/tz';

export const dynamic = 'force-dynamic';
const CHECK = ['Audience matches the offers', 'Content quality is good', 'Understands disclosure rules', 'Realistic expectations', 'Followers look real', 'Has a posting plan'];

export default async function AppDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const a = await one(`select * from applications where id=$1`, [id]);
  if (!a) notFound();
  const events = await q(`select * from application_events where application_id=$1 order by at desc`, [id]);
  const offers = await q(`select id, name from offers where visible order by sort`);
  const tiers = await getSetting<any[]>('tiers');
  const cohort = await cohortStatus();
  const inv = await one(`select * from invites where application_id=$1 order by created_at desc limit 1`, [id]);
  const ans = a.answers ?? {};
  const bset = await getBookingSettings();
  const bookings = await q(`select * from bookings where application_id=$1 order by starts_at desc`, [id]);
  const live = bookings.find((x: any) => x.status === 'booked');
  const back = `/admin/applications/${id}`;
  if (sp.tab === 'answers') {
    const rec = await creatorRecord({ applicationId: id, partnerId: a.partner_id ?? undefined });
    return (
      <>
      <AdminHead title={a.name || a.email} sub={`${a.email} · ${a.phone} · ${[a.state, a.country].filter(Boolean).join(', ')}`} right={<Link href="/admin/applications" className="btn-ghost btn-sm">Back to board</Link>} />
      <Tabs items={[['overview', 'Applicant'], ['answers', 'Profile & answers']]} current="answers" />
        <AnswersPanel sections={rec?.sections ?? []} exportQuery={`application=${id}${a.partner_id ? `&partner=${a.partner_id}` : ''}`} />
      </>
    );
  }
  return (
    <>
      <AdminHead title={a.name || a.email} sub={`${a.email} · ${a.phone} · ${[a.state, a.country].filter(Boolean).join(', ')}`} right={<Link href="/admin/applications" className="btn-ghost btn-sm">Back to board</Link>} />
      <Tabs items={[['overview', 'Applicant'], ['answers', 'Profile & answers']]} current="overview" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <div className="card">
            <div className="flex items-center justify-between"><div className="label">Score</div><Pill>{a.stage.replace('_', ' ')}</Pill></div>
            <div className="num mt-2 text-[40px] font-semibold">{a.score ?? '—'}<span className="text-base text-muted">/100</span></div>
            <ul className="mt-2 space-y-1 text-sm text-muted">{(a.score_reasons ?? []).map((r: string) => <li key={r}>— {r}</li>)}</ul>
            {(a.flags ?? []).length > 0 && <div className="mt-3 space-y-1">{a.flags.map((f: string) => <div key={f} className="rounded-lg bg-[#fde2df] px-3 py-1.5 text-sm text-bad">{f}</div>)}</div>}
            <p className="mt-3 text-xs text-muted">The score is a guide. It never rejects anyone on its own.</p>
          </div>
          <div className="card overflow-x-auto">
            <div className="label">Channels</div>
            <table className="table mt-2"><thead><tr><th>Platform</th><th>Handle</th><th className="text-right">Followers</th><th className="text-right">Avg views</th></tr></thead>
              <tbody>{(ans.socials ?? []).map((s: any, i: number) => {
                const h = String(s.handle ?? '').replace(/^@/, '');
                const href = /^https?:/.test(s.handle) ? s.handle : ({ TikTok: `https://www.tiktok.com/@${h}`, Instagram: `https://www.instagram.com/${h}`, YouTube: `https://www.youtube.com/@${h}`, X: `https://x.com/${h}`, Facebook: `https://www.facebook.com/${h}` } as any)[s.platform];
                return <tr key={i}><td>{s.platform}</td><td>{href ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-uv underline">{s.handle}</a> : s.handle}</td><td className="num text-right">{Number(s.followers || 0).toLocaleString()}</td><td className="num text-right">{Number(s.avg_views || 0).toLocaleString()}</td></tr>;
              })}</tbody></table>
          </div>
          <div className="card grid gap-3 text-sm sm:grid-cols-2">
            {[['Niche', ans.niche], ['Audience age', ans.audience_age], ['Audience location', ans.audience_location], ['Interests', ans.interests], ['Content', (ans.content_styles ?? []).join(', ')], ['Experience', ans.experience], ['Networks used', ans.networks_used], ['Offer fit', (ans.offer_types ?? []).join(', ')], ['Hours / week', ans.hours_per_week], ['90-day goal', ans.goal_90d], ['Email verified', ans.email_verified_at ? 'Yes' : 'Not yet'], ['Fast-track code', a.fast_track_code ?? '—']].map(([k, v]) => <div key={k as string}><div className="label">{k}</div><div className="mt-0.5">{v || '—'}</div></div>)}
            <div className="sm:col-span-2"><div className="label">Why them</div><p className="mt-0.5 whitespace-pre-wrap">{ans.why || '—'}</p></div>
          </div>
        </div>
        <div className="space-y-4">
          {bookings.length > 0 && (
            <div className="card space-y-3" aria-label="Call booking">
              <div className="label">Call</div>
              {live ? (
                <>
                  <p className="text-sm"><b>{fmtInTz(new Date(live.starts_at), bset.timezone)}</b><span className="text-muted"> · {Math.round((new Date(live.ends_at).getTime() - new Date(live.starts_at).getTime()) / 60000)} min</span></p>
                  {live.note && <p className="text-sm text-muted">“{live.note}”</p>}
                  {bset.meeting_link && <a href={bset.meeting_link} className="text-sm text-uv underline" target="_blank" rel="noopener noreferrer">Join video call</a>}
                  <div className="flex gap-2">
                    <form action={bookingOutcome}><input type="hidden" name="booking_id" value={live.id} /><input type="hidden" name="outcome" value="done" /><input type="hidden" name="back" value={back} /><button className="btn-dark btn-sm">Call done</button></form>
                    <form action={bookingOutcome}><input type="hidden" name="booking_id" value={live.id} /><input type="hidden" name="outcome" value="no_show" /><input type="hidden" name="back" value={back} /><button className="btn-ghost btn-sm">No-show (send rebook email)</button></form>
                  </div>
                </>
              ) : <p className="text-sm text-muted">No call booked right now.</p>}
              <ul className="space-y-1 text-xs text-muted">{bookings.map((x: any) => <li key={x.id}>{fmtInTz(new Date(x.starts_at), bset.timezone)} · {x.status.replace('_', '-')}</li>)}</ul>
            </div>
          )}
          <form action={decideApplication} className="card space-y-3">
            <input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} />
            {/* Disabled default button: pressing Enter in a field (e.g. the decline reason) submits nothing instead of clicking "Approve". */}
            <button type="submit" disabled hidden aria-hidden="true" tabIndex={-1} />
            <div className="label">Decision</div>
            {a.call_at && <p className="text-sm">Call: <b>{fmtInTz(new Date(a.call_at), bset.timezone)}</b></p>}
            <p className="text-xs text-muted">Cohort: {cohort.filled} of {cohort.cap} spots filled. When full, approvals go to the waitlist unless you override.</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Cut rate"><select name="cut_bps" className="input" defaultValue="3000"><option value="3000">30% (keeps 70%)</option><option value="2500">25% (keeps 75%)</option><option value="1000">10% (keeps 90%)</option></select></Field>
              <Field label="Starting tier"><select name="tier" className="input">{tiers.map((t: any) => <option key={t.name}>{t.name}</option>)}</select></Field>
            </div>
            <details className="text-sm"><summary className="cursor-pointer text-muted">Limit which offers they see (default: all)</summary>
              <div className="mt-2 grid grid-cols-2 gap-1">{offers.map((o: any) => <label key={o.id} className="flex items-center gap-2"><input type="checkbox" name="offer_access" value={o.id} className="accent-[#5B2EFF]" />{o.name}</label>)}</div></details>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="override" className="accent-[#5B2EFF]" />Override cohort cap</label>
            <div className="grid grid-cols-2 gap-2">
              <button formAction={decideApprove} className="btn-primary col-span-2">Approve and send invite</button>
              <button formAction={decideCallDone} className="btn-ghost btn-sm">Mark call done</button>
              <button formAction={decideWaitlist} className="btn-ghost btn-sm">Waitlist</button>
            </div>
            <Field label="Request more info (message)"><textarea name="message" className="input min-h-[70px] py-2 text-sm" /></Field>
            <button formAction={decideInfo} className="btn-ghost btn-sm w-full">Request more info</button>
            <Field label="Decline reason (optional, sent only if filled)"><input name="reason" className="input text-sm" /></Field>
            <button formAction={decideDecline} className="btn-ghost btn-sm w-full text-bad">Decline</button>
          </form>
          {inv && <div className="card text-sm"><div className="label">Invite</div><p className="mt-1">Sent {new Date(inv.created_at).toLocaleString('en-US')} · {inv.used_at ? 'used' : inv.revoked_at ? 'revoked' : new Date(inv.expires_at) < new Date() ? 'expired' : `expires ${new Date(inv.expires_at).toLocaleDateString('en-US')}`}</p></div>}
          <form action={saveApplicationNotes} className="card space-y-3">
            <input type="hidden" name="id" value={id} />
            <div className="label">Call checklist</div>
            {CHECK.map((c) => <label key={c} className="flex items-center gap-2 text-sm"><input type="checkbox" name="check" value={c} defaultChecked={!!a.checklist?.[c]} className="accent-[#5B2EFF]" />{c}</label>)}
            <Field label="Private notes"><textarea name="notes" className="input min-h-[100px] py-2 text-sm" defaultValue={a.notes} /></Field>
            <button className="btn-dark btn-sm">Save notes</button>
          </form>
          <div className="card"><div className="label">Timeline</div><ul className="mt-2 space-y-1.5 text-sm">{events.map((e: any) => <li key={e.id} className="flex justify-between gap-2"><span>{e.stage.replace('_', ' ')}{e.note ? ` · ${e.note}` : ''}</span><span className="num text-xs text-muted">{new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></li>)}</ul></div>
        </div>
      </div>
    </>
  );
}
