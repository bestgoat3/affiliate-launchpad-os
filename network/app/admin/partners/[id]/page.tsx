import Link from '@/components/AppLink';
import { notFound } from 'next/navigation';
import { q, one } from '@/lib/db';
import { getSetting } from '@/lib/settings';
import { Pill, Field, pct, epc } from '@/components/ui';
import { AdminHead, Kpi, EmptyState, TableWrap, Avatar, Banner } from '@/components/admin/kit';
import CreatorProfileCard from '@/components/CreatorProfileCard';
import AdminCoachingList from '@/components/onboarding/AdminCoachingList';
import AnswersPanel from '@/components/AnswersPanel';
import { Tabs } from '@/components/Shell';
import { creatorRecord } from '@/lib/creator-answers';
import { fmt } from '@/lib/money';
import { linkUrls } from '@/lib/links';
import { updatePartner, setConversionStatus, savePartnerSocials, resetPartnerPassword } from '../../actions';
import CopyButton from '@/components/CopyButton';
import { isResetUrl } from '@/lib/password-reset';
import TrafficSources, { mergeSources } from '@/components/TrafficSources';
import SocialsFields from '@/components/SocialsFields';
import { normalizeSocials } from '@/lib/socials';
import { appUrl } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export default async function PartnerDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const p = await one(`select * from partners where id=$1`, [id]);
  if (!p) notFound();
  const dim = ['source', 'device', 'country', 'hour', 'link', 'offer', 'os'].includes(sp.dim) ? sp.dim : 'offer';
  const DIM: Record<string, string> = { source: `coalesce(c.source, c.utm->>'source','direct')`, device: `coalesce(c.device,'?')`, country: `coalesce(c.country,'??')`, hour: `lpad(extract(hour from c.ts at time zone report_tz())::text,2,'0')||':00'`, link: `coalesce(lk.label,'Main link')`, offer: `o.name`, os: `coalesce(c.os,'?')` };
  if (sp.tab === 'answers') {
    const rec = await creatorRecord({ partnerId: id });
    const apps = await one(`select id from applications where partner_id=$1 or lower(email)=lower($2) limit 1`, [id, p.email]);
    return (
      <>
      <AdminHead title={p.display_name} sub={`${p.email} · /${p.slug} · joined ${new Date(p.created_at).toLocaleDateString('en-US')}${p.is_demo ? ' · demo' : ''}`} right={<div className="flex gap-2"><Pill tone={p.status === 'active' ? 'good' : 'warn'}>{p.status}</Pill>{apps && <Link className="btn-ghost btn-sm" href={`/admin/applications/${apps.id}`}>Application</Link>}</div>} />
      <Tabs items={[['overview', 'Overview'], ['answers', 'Profile & answers']]} current="answers" />
        <AnswersPanel sections={rec?.sections ?? []} exportQuery={`partner=${id}`} />
      </>
    );
  }
  const [srcRows, profileViews, sum, bd, links, conv, offers, overrides, flags, apps] = await Promise.all([
    q(`select coalesce(c.source, c.utm->>'source','direct') k, count(c.id)::int clicks, count(c.id) filter (where c.is_unique)::int uniques, count(l.id) filter (where not l.sync_adj)::int conv, coalesce(sum(l.gross_cents),0)::int gross
      from clicks c left join posted_ledger l on l.click_id=c.id and l.kind='commission' and l.status <> 'reversed' where c.partner_id=$1 and not c.is_bot group by 1`, [id]),
    one(`select count(*) filter (where kind='view' and page='profile')::int views, count(*) filter (where kind='cta' and page='profile')::int ctas from page_events where partner_id=$1`, [id]),
    one(`select (select count(*)::int from clicks where partner_id=$1 and not is_bot) clicks, (select count(*)::int from clicks where partner_id=$1 and not is_bot and is_unique) uniques,
      count(*) filter (where kind='commission' and not sync_adj and status <> 'reversed')::int conv, coalesce(sum(gross_cents) filter (where status <> 'reversed'),0)::int gross,
      coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::int net, coalesce(sum(platform_cents) filter (where status <> 'reversed'),0)::int profit,
      coalesce(sum(net_cents) filter (where status='approved' and payout_id is null),0)::int owed from posted_ledger where partner_id=$1`, [id]),
    q(`select ${DIM[dim]} k, count(c.id)::int clicks, count(l.id) filter (where not l.sync_adj)::int conv, coalesce(sum(l.gross_cents),0)::int gross, coalesce(sum(l.net_cents),0)::int net
      from clicks c join offers o on o.id=c.offer_id left join links lk on lk.id=c.link_id left join posted_ledger l on l.click_id=c.id and l.kind='commission' and l.status <> 'reversed'
      where c.partner_id=$1 and not c.is_bot group by 1 order by gross desc, clicks desc limit 30`, [id]),
    q(`select lk.*, o.name offer_name, o.slug offer_slug, (select count(*)::int from clicks c where c.link_id=lk.id) clicks from links lk join offers o on o.id=lk.offer_id where lk.partner_id=$1 order by o.sort, lk.sub_slug nulls first`, [id]),
    q(`select c.id, c.status, c.gross_cents, c.occurred_at, c.source, o.name offer, l.net_cents from conversions c left join offers o on o.id=c.offer_id left join posted_ledger l on l.conversion_id=c.id and l.kind='commission' where c.partner_id=$1 and c.occurred_at < posted_cutoff() order by c.occurred_at desc limit 50`, [id]),
    q(`select id, name from offers order by sort`),
    q(`select r.offer_id, r.cut_bps, o.name from partner_offer_rates r join offers o on o.id=r.offer_id where r.partner_id=$1`, [id]),
    q(`select * from fraud_flags where partner_id=$1 order by created_at desc limit 20`, [id]),
    one(`select id from applications where partner_id=$1`, [id]),
  ]);
  const tiers = await getSetting<any[]>('tiers');
  const loginEmail = (await one<{ email: string }>(`select email from users where id=$1`, [p.user_id]))?.email ?? null;
  const linkRows = await Promise.all(links.map(async (l: any) => ({ ...l, ...(await linkUrls(p.slug, l.offer_slug, l.sub_slug, l.code)) })));
  return (
    <>
      <AdminHead title={p.display_name} sub={`${p.email} · /${p.slug} · joined ${new Date(p.created_at).toLocaleDateString('en-US')}${p.is_demo ? ' · demo' : ''}`} right={<div className="flex gap-2"><Pill tone={p.status === 'active' ? 'good' : 'warn'}>{p.status}</Pill>{apps && <Link className="btn-ghost btn-sm" href={`/admin/applications/${apps.id}`}>Application</Link>}</div>} />
      <Tabs items={[['overview', 'Overview'], ['answers', 'Profile & answers']]} current="overview" />
      {sp.saved && <Banner tone="good">Saved.</Banner>}
      <CreatorProfileCard p={p} />
      <AdminCoachingList partnerId={p.id} />
      <div className="mt-6" />
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Kpi label="Clicks" value={sum!.clicks} hint={`${sum!.uniques} unique`} /><Kpi label="Conversions" value={sum!.conv} hint={`CVR ${pct(sum!.conv, sum!.clicks)}`} />
        <Kpi label="Gross" value={sum!.gross} money /><Kpi label="Partner net" value={sum!.net} money /><Kpi label="Your profit" value={sum!.profit} money /><Kpi label="Owed now" value={sum!.owed} money />
      </section>
      <div className="mt-6"><TrafficSources rows={mergeSources(srcRows.map((r: any) => ({ key: r.k, clicks: r.clicks, uniques: r.uniques, conversions: r.conv, value: r.gross })))} valueLabel="Gross" title="Traffic sources · all time" /></div>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          <div className="card overflow-x-auto">
            <div className="mb-3 flex flex-wrap gap-1">{Object.keys(DIM).map((d) => <Link key={d} href={`?dim=${d}`} className={`chip ${dim === d ? 'bg-ink text-pearl' : ''}`}>{d}</Link>)}</div>
            {bd.length ? <table className="table"><thead><tr><th>{dim}</th><th className="text-right">Clicks</th><th className="text-right">Conv.</th><th className="text-right">CVR</th><th className="text-right">EPC</th><th className="text-right">Gross</th><th className="text-right">Net</th></tr></thead>
              <tbody>{bd.map((r: any) => <tr key={r.k}><td>{r.k}</td><td className="num text-right">{r.clicks}</td><td className="num text-right">{r.conv}</td><td className="num text-right">{pct(r.conv, r.clicks)}</td><td className="num text-right">{epc(r.gross, r.clicks)}</td><td className="num text-right">{fmt(r.gross)}</td><td className="num text-right">{fmt(r.net)}</td></tr>)}</tbody></table> : <EmptyState title="No clicks yet" />}
          </div>
          <div className="card overflow-x-auto"><div className="label mb-2">Links</div>
            <table className="table"><tbody>{linkRows.map((l: any) => <tr key={l.id}><td>{l.offer_name}<div className="text-xs text-muted">{l.label}</div></td><td><code className="text-xs">{l.full}</code></td><td className="num text-right">{l.clicks}</td></tr>)}</tbody></table></div>
          <div className="card overflow-x-auto"><div className="label mb-2">Conversions</div>
            {conv.length ? <table className="table"><thead><tr><th>Date</th><th>Offer</th><th>Source</th><th className="text-right">Gross</th><th className="text-right">Net</th><th>Status</th></tr></thead>
              <tbody>{conv.map((c: any) => <tr key={c.id}><td className="text-xs">{new Date(c.occurred_at).toLocaleDateString('en-US')}</td><td>{c.offer}</td><td className="text-xs">{c.source}</td><td className="num text-right">{fmt(c.gross_cents)}</td><td className="num text-right">{c.net_cents != null ? fmt(c.net_cents) : '—'}</td>
                <td><form action={setConversionStatus} className="flex gap-1"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="back" value={`/admin/partners/${id}`} />
                  <select name="status" defaultValue={c.status} className="input !min-h-[30px] w-28 text-xs" disabled={c.status === 'paid'}>{['pending', 'approved', 'reversed', 'paid'].map((s) => <option key={s} disabled={s === 'paid'}>{s}</option>)}</select>{c.status !== 'paid' && <button className="btn-ghost btn-sm">Set</button>}</form></td></tr>)}</tbody></table> : <EmptyState title="No conversions yet" />}
          </div>
        </div>
        <div className="space-y-4">
          <div className="card space-y-3">
            <div className="label">Cut rate</div>
            <div className="flex gap-2">{[1000, 2500, 3000].map((b) => <form key={b} action={updatePartner}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="cut" /><input type="hidden" name="cut_bps" value={b} /><button className={p.cut_bps === b ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}>{b / 100}%</button></form>)}</div>
            <p className="text-xs text-muted">Applies to new conversions only. History keeps the rate it was earned at.</p></div>
          <div className="card space-y-3"><div className="label">Per-offer override</div>
            {overrides.map((o: any) => <div key={o.offer_id} className="flex justify-between text-sm"><span>{o.name}</span><span className="num">{o.cut_bps / 100}%</span></div>)}
            <form action={updatePartner} className="flex gap-2"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="override" />
              <select name="offer_id" className="input text-sm">{offers.map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
              <select name="cut_bps" className="input w-28 text-sm"><option value="2500">25%</option><option value="3000">30%</option><option value="2000">20%</option><option value="1000">10%</option><option value="">Remove</option></select><button className="btn-dark btn-sm">Set</button></form></div>
          <div className="card space-y-2">
            <div className="label">Profile page</div>
            <a href={`/c/${p.slug}`} target="_blank" rel="noopener noreferrer" className="block break-all text-sm text-uv underline">{appUrl()}/c/{p.slug}</a>
            <p className="text-xs text-muted"><span className="num">{profileViews?.views ?? 0}</span> views · <span className="num">{profileViews?.ctas ?? 0}</span> offer clicks</p>
          </div>
          <form action={savePartnerSocials} className="card space-y-3"><input type="hidden" name="id" value={id} />
            <SocialsFields socials={normalizeSocials(p.socials ?? [])} rows={3} avatarUrl={p.avatar_url ?? null} />
            <button className="btn-dark btn-sm">Save socials</button></form>
          <form action={updatePartner} className="card space-y-3"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="sms" />
            <div className="label">Text messages</div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="sms_opt_in" defaultChecked={!!p.sms_opt_in} className="accent-[#5B2EFF]" />Opted in to SMS broadcasts</label>
            <p className="text-xs text-muted">Only tick this when the creator agreed to receive texts. Phone: {p.profile?.phone || 'not on file'}.</p>
            <button className="btn-dark btn-sm">Save</button></form>
          <form action={updatePartner} className="card space-y-3"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="tier" />
            <Field label="Tier"><select name="tier" defaultValue={p.tier} className="input">{tiers.map((t: any) => <option key={t.name}>{t.name}</option>)}</select></Field><button className="btn-dark btn-sm">Save tier</button></form>
          <form action={updatePartner} className="card space-y-3"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="access" />
            <div className="label">Offer access</div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="all_offers" defaultChecked={p.offer_access == null} className="accent-[#5B2EFF]" />All visible offers</label>
            <div className="grid grid-cols-2 gap-1 text-sm">{offers.map((o: any) => <label key={o.id} className="flex items-center gap-2"><input type="checkbox" name="offer_access" value={o.id} defaultChecked={(p.offer_access ?? []).includes(o.id)} className="accent-[#5B2EFF]" />{o.name}</label>)}</div>
            <button className="btn-dark btn-sm">Save access</button></form>
          <form action={updatePartner} className="card space-y-3"><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="notes" />
            <Field label="Compliance status"><select name="compliance_status" defaultValue={p.compliance_status} className="input"><option value="ok">OK</option><option value="warning">Warning</option><option value="review">Under review</option></select></Field>
            <Field label="Notes"><textarea name="notes" defaultValue={p.notes} className="input min-h-[90px] py-2 text-sm" /></Field><button className="btn-dark btn-sm">Save notes</button></form>
          <div className="card space-y-2"><div className="label">Account</div>
            <div className="flex flex-wrap gap-2">
              {p.status !== 'paused' && p.status !== 'removed' && <form action={updatePartner}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="pause" /><button className="btn-ghost btn-sm">Pause</button></form>}
              {(p.status === 'paused' || p.status === 'removed') && <form action={updatePartner}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="reactivate" /><button className="btn-ghost btn-sm">Reactivate</button></form>}
              {p.status !== 'removed' && <form action={updatePartner}><input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="remove" /><button className="btn-ghost btn-sm text-bad">Remove</button></form>}
            </div>
            <p className="text-xs text-muted">Removed partners&apos; links show a neutral page. Earned commissions stay in the ledger.</p></div>
          <div id="password-reset" className="card scroll-mt-24 space-y-3">
            <div className="label">Password</div>
            {isResetUrl(sp.pwreset_link) ? (
              <div className="rounded-2xl border border-iris/60 bg-iris/20 p-3" role="status">
                <p className="text-sm font-medium">{sp.pwreset === 'sent' ? `Reset link emailed to ${loginEmail}.` : 'The email did not send. Send this link by DM instead.'}</p>
                <p className="mt-1 text-xs text-muted">Shown once. It works one time and expires in 60 minutes. Anyone with it can set this creator&apos;s password, so only send it to them directly.</p>
                <div className="mt-2 flex items-start gap-2"><code className="min-w-0 flex-1 break-all text-xs">{sp.pwreset_link}</code><CopyButton text={sp.pwreset_link} /></div>
              </div>
            ) : sp.pwreset_error ? (
              <p role="alert" className="rounded-xl bg-[#fde2df] px-3 py-2 text-sm text-bad">{sp.pwreset_error === 'removed' ? 'This creator is removed. Reactivate them before resetting their password.' : 'This creator has no login yet. They set a password when they accept their invite.'}</p>
            ) : null}
            {p.status !== 'removed' && loginEmail && (
              <form action={resetPartnerPassword}><input type="hidden" name="id" value={id} /><button className="btn-ghost btn-sm">{sp.pwreset_link ? 'Make a new link' : 'Reset password'}</button></form>
            )}
            <p className="text-xs text-muted">{p.status === 'removed' ? 'Removed creators cannot log in. Reactivate them first to reset their password.' : !loginEmail ? 'No login yet. They choose a password when they accept their invite.' : `Emails a reset link to ${loginEmail} and shows it here so you can also send it by DM. Their current password keeps working until they choose a new one; then they're logged out everywhere.`}</p>
          </div>
          {flags.length > 0 && <div className="card"><div className="label mb-2">Flags</div><ul className="space-y-1.5 text-sm">{flags.map((f: any) => <li key={f.id}><Pill tone={f.status === 'open' ? 'bad' : 'neutral'}>{f.kind}</Pill> <span className="text-muted">{f.detail}</span></li>)}</ul></div>}
        </div>
      </div>
    </>
  );
}
