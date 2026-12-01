import { fmtInTz } from '@/lib/booking/tz';
import { getBookingSettings } from '@/lib/booking/service';
import Link from '@/components/AppLink';
import { q } from '@/lib/db';
import { cohortStatus } from '@/lib/settings';
import { Pill, Field } from '@/components/ui';
import { AdminHead, EmptyState, TableWrap, Avatar, Banner } from '@/components/admin/kit';
import { Tabs } from '@/components/Shell';
import { decideApplication, createInviteCode } from '../actions';
import { InviteCreatorForm, InviteProgressTable } from '@/components/InviteCreator';
import { appUrl } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Applications' };
const COLS: [string, string][] = [['auto_scored', 'New'], ['call_booked', 'Call booked'], ['call_done', 'Call done'], ['info_requested', 'Info requested'], ['approved', 'Approved'], ['invited', 'Invited'], ['account_setup', 'Account set up'], ['active', 'Active'], ['waitlisted', 'Waitlist'], ['declined', 'Declined']];
const scoreTone = (n: number) => (n >= 70 ? 'good' : n >= 45 ? 'warn' : 'bad');
const COL_TONE: Record<string, string> = { auto_scored: 'bg-uv', call_booked: 'bg-[#8B6BFF]', call_done: 'bg-iris', info_requested: 'bg-[#d97706]', approved: 'bg-good', invited: 'bg-[#5fc7ae]', account_setup: 'bg-[#0ea5e9]', active: 'bg-good', waitlisted: 'bg-muted/60', declined: 'bg-bad' };
function ScoreRing({ score }: { score: number }) {
  const c = 2 * Math.PI * 14, t = scoreTone(score);
  const col = t === 'good' ? '#0F7B5F' : t === 'warn' ? '#d97706' : '#B42318';
  return (
    <span className="relative grid h-9 w-9 shrink-0 place-items-center" title={`Score ${score} of 100`}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden><circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeOpacity=".08" strokeWidth="3" /><circle cx="18" cy="18" r="14" fill="none" stroke={col} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} /></svg>
      <span className="num text-[11px] font-semibold">{score}</span>
    </span>
  );
}

export default async function Applications({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const view = sp.tab === 'table' ? 'table' : sp.tab === 'invites' ? 'invites' : 'board';
  const term = (sp.q ?? '').trim();
  const btz = (await getBookingSettings()).timezone;
  const apps = await q(`select id, name, email, stage, score, flags, call_at, created_at, submitted_at, is_demo, fast_track_code, answers->'socials' socials
    from applications where stage <> 'started' and ($1 = '' or name ilike '%' || $1 || '%' or email ilike '%' || $1 || '%')
    and ($2 = '' or stage = $2) order by ${sp.sort === 'new' ? 'submitted_at desc' : 'score desc nulls last, submitted_at desc'} limit 500`, [term, sp.stage ?? '']);
  const cohort = await cohortStatus();
  const codes = await q(`select * from invite_codes order by created_at desc`);
  const started = (await q(`select count(*)::int n from applications where stage='started'`))[0].n;
  return (
    <>
      <AdminHead title="Applications" sub={`Cohort: ${cohort.filled} of ${cohort.cap} spots filled · ${started} unfinished applications`} />
      {sp.invited && !sp.link && <Banner tone="good">Invite sent.</Banner>}
      {sp.error && <Banner tone="bad">{sp.error === 'exists' ? 'That email already has an account.' : 'Enter a valid email.'}</Banner>}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Tabs items={[['board', 'Board'], ['table', 'Table'], ['invites', 'Invites & codes']]} current={view} />
        {view !== 'invites' && <form className="flex w-full gap-2 sm:w-auto"><input type="hidden" name="tab" value={view} /><input name="q" defaultValue={term} placeholder="Search name or email" className="input !min-h-[36px] min-w-0 flex-1 text-sm sm:w-56 sm:flex-none" /><button className="btn-ghost btn-sm">Search</button></form>}
      </div>

      {view === 'board' && (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {COLS.map(([st, label]) => {
            const items = apps.filter((a: any) => a.stage === st);
            return (
              <div key={st} className="w-[18.5rem] shrink-0 rounded-2xl border border-line/[.06] bg-card/30 p-2.5 backdrop-blur-sm">
                <div className="mb-2.5 flex items-center justify-between px-1.5 pt-1"><span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${COL_TONE[st] ?? 'bg-muted/50'}`} /><span className="text-[12px] font-semibold uppercase tracking-[0.14em]">{label}</span></span><span className="num rounded-full bg-line/5 px-2 py-0.5 text-[11.5px] font-semibold text-muted">{items.length}</span></div>
                <div className="space-y-2">
                  {items.map((a: any) => (
                    <Link key={a.id} href={`/admin/applications/${a.id}`} className="glass block p-3.5 transition will-change-transform hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-uv motion-reduce:hover:translate-y-0">
                      <div className="flex items-start gap-3"><Avatar name={a.name} size={34} /><div className="min-w-0 flex-1"><div className="truncate font-semibold">{a.name}</div><div className="truncate text-[11.5px] text-muted">{a.email}</div></div>{a.score != null && <ScoreRing score={a.score} />}</div>
                      <div className="mt-2 truncate text-xs text-muted">{(a.socials ?? []).map((s: any) => `${s.platform} ${Number(s.followers || 0).toLocaleString()}`).join(' · ') || a.email}</div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {a.call_at && <Pill tone="uv">{fmtInTz(new Date(a.call_at), btz)}</Pill>}
                        {(a.flags ?? []).length > 0 && <Pill tone="bad">{a.flags.length} flag{a.flags.length > 1 ? 's' : ''}</Pill>}
                        {a.fast_track_code && <Pill tone="good">Fast-track</Pill>}
                        {a.is_demo && <Pill>demo</Pill>}
                      </div>
                    </Link>
                  ))}
                  {!items.length && <div className="rounded-xl border border-dashed border-line/10 p-4 text-center text-xs text-muted">Nothing here</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'table' && (
        <form action={decideApplication} className="card">
          <input type="hidden" name="back" value="/admin/applications?tab=table" />
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="label">Bulk:</span>
            <select name="decision" className="input !min-h-[36px] w-44 text-sm"><option value="approve">Approve (default terms)</option><option value="waitlist">Waitlist</option><option value="decline">Decline</option><option value="call_done">Mark call done</option></select>
            <button className="btn-dark btn-sm">Apply to selected</button>
            <Link href="?tab=table&sort=new" className="ml-auto text-muted">Sort: newest</Link><Link href="?tab=table" className="text-muted">Sort: score</Link>
          </div>
          {apps.length ? <TableWrap><table className="table"><thead><tr><th></th><th>Name</th><th>Stage</th><th className="text-right">Score</th><th>Flags</th><th>Call</th><th>Applied</th></tr></thead>
            <tbody>{apps.map((a: any) => <tr key={a.id}><td><input type="checkbox" name="id" value={a.id} aria-label={`Select ${a.name}`} className="accent-[#5B2EFF]" /></td><td><Link href={`/admin/applications/${a.id}`} className="font-medium hover:text-uv">{a.name}</Link><div className="text-xs text-muted">{a.email}</div></td><td><Pill>{a.stage.replace('_', ' ')}</Pill></td><td className="num text-right">{a.score ?? '—'}</td><td className="text-xs text-bad">{(a.flags ?? []).join('; ')}</td><td className="text-xs">{a.call_at ? fmtInTz(new Date(a.call_at), btz) : '—'}</td><td className="text-xs">{a.submitted_at ? new Date(a.submitted_at).toLocaleDateString('en-US') : '—'}</td></tr>)}</tbody></table></TableWrap>
            : <EmptyState icon="applications" title="No applications yet" body="Share the landing page. Applications land here, scored, as soon as they're submitted." />}
        </form>
      )}

      {view === 'invites' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InviteCreatorForm link={sp.link} invited={sp.invited} />
          <div className="card">
            <div className="label">Fast-track invite codes</div>
            <p className="mt-1 text-sm text-muted">Share a private link. Applicants who use it are marked fast-track on the board.</p>
            <form action={createInviteCode} className="mt-3 flex gap-2"><input name="label" className="input min-w-0 flex-1" placeholder="Label (e.g. IG DM batch)" /><input name="max_uses" className="input w-20 shrink-0" type="number" min={1} defaultValue={25} aria-label="How many people can use it" title="How many people can use it" /><button className="btn-dark btn-sm">Create</button></form>
            <ul className="mt-4 space-y-2 text-sm">{codes.map((c: any) => <li key={c.code} className="flex justify-between gap-2"><span className="min-w-0"><span className="block truncate text-xs text-muted">{c.label || 'No label'}</span><code className="block truncate">{appUrl()}/apply?code={c.code}</code></span><span className="num shrink-0 text-muted">{c.uses}/{c.max_uses}</span></li>)}</ul>
          </div>
          <div className="lg:col-span-2"><InviteProgressTable /></div>
        </div>
      )}
    </>
  );
}
