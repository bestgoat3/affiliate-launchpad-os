import Link from '@/components/AppLink';
import { q } from '@/lib/db';
import { Pill } from '@/components/ui';
import { AdminHead, EmptyState, Kpi, TableWrap, Avatar, Banner, Segmented } from '@/components/admin/kit';
import { isDemoMode } from '@/lib/admin-data';
import { fmt } from '@/lib/money';
import AdminCoachingList from '@/components/onboarding/AdminCoachingList';
import { InviteCreatorForm, partnerOnboardingStep } from '@/components/InviteCreator';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Partners' };

export default async function Partners({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  // Same rule as the Overview: with no real creators yet, the demo creators show by default.
  const demo = sp.view === 'demo' || (sp.view !== 'real' && await isDemoMode());
  const view = demo ? 'demo' : 'real';
  const STATUSES: [string, string][] = [['', 'All'], ['active', 'Active'], ['onboarding', 'Onboarding'], ['paused', 'Paused'], ['removed', 'Removed']];
  const rows = await q(`select p.id, p.display_name, p.email, p.status, p.onboarding, p.avatar_url, p.cut_bps, p.tier, p.is_demo, p.compliance_status, p.last_click_at,
      coalesce(sum(l.net_cents) filter (where l.status <> 'reversed'),0)::int net, coalesce(sum(l.platform_cents) filter (where l.status <> 'reversed'),0)::int profit,
      (select count(*)::int from fraud_flags f where f.partner_id=p.id and f.status='open') flags
    from partners p left join posted_ledger l on l.partner_id=p.id where ($1 = '' or p.status=$1) and (p.is_demo = $2) group by p.id order by net desc`, [sp.status ?? '', demo]);
  return (
    <>
      <AdminHead title="Partners" sub="Click a partner for every link, click and conversion." right={<div className="flex flex-wrap items-center gap-2 text-sm">
        <Segmented current={view} items={[{ key: 'real', label: 'Real', href: `?view=real${sp.status ? '&status=' + sp.status : ''}` }, { key: 'demo', label: 'Demo', href: `?view=demo${sp.status ? '&status=' + sp.status : ''}` }]} />
        {STATUSES.map(([s, l]) => <Link key={s} href={`?status=${s}&view=${view}`} className={`chip !py-1 ${(sp.status ?? '') === s ? 'bg-ink text-pearl [[data-theme=dark]_&]:bg-pearl [[data-theme=dark]_&]:text-ink' : ''}`}>{l}</Link>)}</div>} />
      <AdminCoachingList title="Upcoming growth calls" />
      <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Partners shown" value={rows.length} hint={`${rows.filter((r: any) => r.status === 'active').length} active`} />
        <Kpi label="Onboarding" value={rows.filter((r: any) => r.status === 'onboarding').length} hint="Invited, not live yet" />
        <Kpi label="Partner net earned" value={rows.reduce((a: number, r: any) => a + r.net, 0)} money hint="Posted, all time" />
        <Kpi feature label="Your profit from them" value={rows.reduce((a: number, r: any) => a + r.profit, 0)} money hint="Posted, all time" />
      </section>
      {sp.error && <Banner tone="bad">{sp.error === 'exists' ? 'That email already has an account.' : 'Enter a valid email.'}</Banner>}
      <div className="card">
        {rows.length ? <TableWrap><table className="table"><thead><tr><th>Partner</th><th>Status</th><th>Cut</th><th>Tier</th><th>Compliance</th><th className="text-right">Net earned</th><th className="text-right">Your profit</th><th>Last click</th></tr></thead>
          <tbody>{rows.map((p: any) => <tr key={p.id}><td><div className="flex items-center gap-3"><Avatar name={p.display_name} partnerId={p.id} size={36} /><div><Link href={`/admin/partners/${p.id}`} className="font-medium hover:text-uv">{p.display_name}</Link><div className="text-xs text-muted">{p.email}</div>{p.status === 'onboarding' && <div className="text-xs text-uv">{partnerOnboardingStep(p.status, p.onboarding).label}</div>}</div></div></td>
            <td><Pill tone={p.status === 'active' ? 'good' : p.status === 'paused' ? 'warn' : p.status === 'removed' ? 'bad' : 'uv'}>{p.status}</Pill></td><td className="num">{p.cut_bps / 100}%</td><td>{p.tier}</td>
            <td>{p.flags > 0 ? <Pill tone="bad">{p.flags} flags</Pill> : <span className="text-muted">{p.compliance_status}</span>}</td>
            <td className="num text-right">{fmt(p.net)}</td><td className="num text-right">{fmt(p.profit)}</td><td className="text-xs text-muted">{p.last_click_at ? new Date(p.last_click_at).toLocaleDateString('en-US') : '—'}</td></tr>)}</tbody></table></TableWrap>
          : <EmptyState icon="partners" title="No partners here" body={demo ? 'Reseed the demo from the Overview to bring the sample creators back.' : 'Approved creators show up once they set up their account. Invite one below.'} />}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <InviteCreatorForm back="/admin/partners" link={sp.link} invited={sp.invited} />
        <div className="card text-sm text-muted">
          <div className="label mb-2">How creator onboarding works</div>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>You send the invite here. It comes from the partnerships team with one button.</li>
            <li>They fill a guided profile: platforms, audience, goals, photo. It saves as they go.</li>
            <li>They create a login, e-sign the agreement and pass the compliance check.</li>
            <li>Payout and tax happen on the payment partner&apos;s secure pages.</li>
            <li>They pick offers and their links unlock. You get an alert when they finish.</li>
          </ol>
          <Link href="/admin/applications?tab=invites" className="mt-3 inline-block text-uv underline">See every invite&apos;s progress</Link>
        </div>
      </div>
    </>
  );
}
