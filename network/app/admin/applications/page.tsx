import { fmtInTz } from '@/lib/booking/tz';
import { getBookingSettings } from '@/lib/booking/service';
import Link from 'next/link';
import { q } from '@/lib/db';
import { cohortStatus } from '@/lib/settings';
import { PageHead, Pill, Field, Empty } from '@/components/ui';
import { Tabs } from '@/components/Shell';
import { decideApplication, addCreator, createInviteCode, resendInvite, revokeInvite } from '../actions';
import { appUrl } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Applications' };
const COLS: [string, string][] = [['auto_scored', 'New'], ['call_booked', 'Call booked'], ['call_done', 'Call done'], ['info_requested', 'Info requested'], ['approved', 'Approved'], ['invited', 'Invited'], ['account_setup', 'Account set up'], ['active', 'Active'], ['waitlisted', 'Waitlist'], ['declined', 'Declined']];
const scoreTone = (n: number) => (n >= 70 ? 'good' : n >= 45 ? 'warn' : 'bad');

export default async function Applications({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const view = sp.tab === 'table' ? 'table' : sp.tab === 'invites' ? 'invites' : 'board';
  const term = (sp.q ?? '').trim();
  const btz = (await getBookingSettings()).timezone;
  const apps = await q(`select id, name, email, stage, score, flags, call_at, created_at, submitted_at, is_demo, fast_track_code, answers->'socials' socials
    from applications where stage <> 'started' and ($1 = '' or name ilike '%' || $1 || '%' or email ilike '%' || $1 || '%')
    and ($2 = '' or stage = $2) order by ${sp.sort === 'new' ? 'submitted_at desc' : 'score desc nulls last, submitted_at desc'} limit 500`, [term, sp.stage ?? '']);
  const cohort = await cohortStatus();
  const invites = await q(`select id, email, name, created_at, expires_at, used_at, revoked_at from invites order by created_at desc limit 100`);
  const codes = await q(`select * from invite_codes order by created_at desc`);
  const started = (await q(`select count(*)::int n from applications where stage='started'`))[0].n;
  return (
    <>
      <PageHead title="Applications" sub={`Cohort: ${cohort.filled} of ${cohort.cap} spots filled · ${started} unfinished applications`} />
      {sp.invited && <p className="mb-4 rounded-xl bg-aqua/50 px-4 py-2 text-sm">Invite sent.</p>}
      {sp.error && <p className="mb-4 rounded-xl bg-[#fde2df] px-4 py-2 text-sm text-bad">{sp.error === 'exists' ? 'That email already has an account.' : 'Enter a valid email.'}</p>}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Tabs items={[['board', 'Board'], ['table', 'Table'], ['invites', 'Invites & codes']]} current={view} />
        <form className="flex gap-2"><input type="hidden" name="tab" value={view} /><input name="q" defaultValue={term} placeholder="Search name or email" className="input !min-h-[36px] w-56 text-sm" /><button className="btn-ghost btn-sm">Search</button></form>
      </div>

      {view === 'board' && (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {COLS.map(([st, label]) => {
            const items = apps.filter((a: any) => a.stage === st);
            return (
              <div key={st} className="w-72 shrink-0">
                <div className="mb-2 flex items-center justify-between px-1"><span className="label">{label}</span><span className="num text-xs text-muted">{items.length}</span></div>
                <div className="space-y-2">
                  {items.map((a: any) => (
                    <Link key={a.id} href={`/admin/applications/${a.id}`} className="glass block p-3 transition hover:shadow-lift">
                      <div className="flex items-start justify-between gap-2"><span className="font-medium">{a.name}</span>{a.score != null && <Pill tone={scoreTone(a.score)}>{a.score}</Pill>}</div>
                      <div className="mt-1 truncate text-xs text-muted">{(a.socials ?? []).map((s: any) => `${s.platform} ${Number(s.followers || 0).toLocaleString()}`).join(' · ') || a.email}</div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {a.call_at && <Pill tone="uv">{fmtInTz(new Date(a.call_at), btz)}</Pill>}
                        {(a.flags ?? []).length > 0 && <Pill tone="bad">{a.flags.length} flag{a.flags.length > 1 ? 's' : ''}</Pill>}
                        {a.fast_track_code && <Pill tone="good">Fast-track</Pill>}
                        {a.is_demo && <Pill>demo</Pill>}
                      </div>
                    </Link>
                  ))}
                  {!items.length && <div className="rounded-xl border border-dashed border-line/10 p-3 text-center text-xs text-muted">Empty</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'table' && (
        <form action={decideApplication} className="card overflow-x-auto">
          <input type="hidden" name="back" value="/admin/applications?tab=table" />
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="label">Bulk:</span>
            <select name="decision" className="input !min-h-[36px] w-44 text-sm"><option value="approve">Approve (default terms)</option><option value="waitlist">Waitlist</option><option value="decline">Decline</option><option value="call_done">Mark call done</option></select>
            <button className="btn-dark btn-sm">Apply to selected</button>
            <Link href="?tab=table&sort=new" className="ml-auto text-muted">Sort: newest</Link><Link href="?tab=table" className="text-muted">Sort: score</Link>
          </div>
          {apps.length ? <table className="table"><thead><tr><th></th><th>Name</th><th>Stage</th><th className="text-right">Score</th><th>Flags</th><th>Call</th><th>Applied</th></tr></thead>
            <tbody>{apps.map((a: any) => <tr key={a.id}><td><input type="checkbox" name="id" value={a.id} aria-label={`Select ${a.name}`} className="accent-[#5B2EFF]" /></td><td><Link href={`/admin/applications/${a.id}`} className="font-medium hover:text-uv">{a.name}</Link><div className="text-xs text-muted">{a.email}</div></td><td><Pill>{a.stage.replace('_', ' ')}</Pill></td><td className="num text-right">{a.score ?? '—'}</td><td className="text-xs text-bad">{(a.flags ?? []).join('; ')}</td><td className="text-xs">{a.call_at ? fmtInTz(new Date(a.call_at), btz) : '—'}</td><td className="text-xs">{a.submitted_at ? new Date(a.submitted_at).toLocaleDateString('en-US') : '—'}</td></tr>)}</tbody></table>
            : <Empty title="No applications yet" body="Share the landing page. Applications land here, scored, as soon as they're submitted." />}
        </form>
      )}

      {view === 'invites' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form action={addCreator} className="card space-y-3">
            <div className="label">Add creator directly</div>
            <p className="text-sm text-muted">For people you already know. Skips the application and sends the private invite email now.</p>
            <Field label="Name"><input name="name" className="input" required /></Field>
            <Field label="Email"><input name="email" type="email" className="input" required /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Cut"><select name="cut_bps" className="input"><option value="3000">30%</option><option value="2500">25%</option></select></Field>
              <Field label="Starting tier"><input name="tier" className="input" defaultValue="Associate" /></Field>
            </div>
            <button className="btn-primary">Send invite</button>
          </form>
          <div className="card">
            <div className="label">Fast-track invite codes</div>
            <p className="mt-1 text-sm text-muted">Share a private link. Applicants who use it are marked fast-track on the board.</p>
            <form action={createInviteCode} className="mt-3 flex gap-2"><input name="label" className="input" placeholder="Label (e.g. IG DM batch)" /><input name="max_uses" className="input w-24" type="number" defaultValue={25} aria-label="Max uses" /><button className="btn-dark btn-sm">Create</button></form>
            <ul className="mt-4 space-y-2 text-sm">{codes.map((c: any) => <li key={c.code} className="flex justify-between gap-2"><code className="truncate">{appUrl()}/apply?code={c.code}</code><span className="num text-muted">{c.uses}/{c.max_uses}</span></li>)}</ul>
          </div>
          <div className="card lg:col-span-2 overflow-x-auto">
            <div className="label mb-2">Invites</div>
            <table className="table"><thead><tr><th>Email</th><th>Sent</th><th>Status</th><th></th></tr></thead>
              <tbody>{invites.map((i: any) => {
                const st = i.used_at ? 'used' : i.revoked_at ? 'revoked' : new Date(i.expires_at) < new Date() ? 'expired' : 'open';
                return <tr key={i.id}><td>{i.email}</td><td className="text-xs">{new Date(i.created_at).toLocaleDateString('en-US')}</td><td><Pill tone={st === 'used' ? 'good' : st === 'open' ? 'uv' : 'bad'}>{st}</Pill></td>
                  <td className="flex justify-end gap-2">{!i.used_at && <form action={resendInvite}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="back" value="/admin/applications?tab=invites" /><button className="btn-ghost btn-sm">Resend</button></form>}
                    {st === 'open' && <form action={revokeInvite}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="back" value="/admin/applications?tab=invites" /><button className="btn-ghost btn-sm">Revoke</button></form>}</td></tr>;
              })}</tbody></table>
          </div>
        </div>
      )}
    </>
  );
}
