import Link from '@/components/AppLink';
import { q } from '@/lib/db';
import { getSetting } from '@/lib/settings';
import { PageHead, Pill, Field } from '@/components/ui';
import { checkOfferLink, confirmOfferLink } from '../actions';
import { fmt, netFor, DEFAULT_CUT_BPS } from '@/lib/money';
import { ownerNameLeak, looksLikePersonalLandingPage, OPAQUE_LINK_HINT } from '@/lib/guard';
import CompanyLogo from '@/components/CompanyLogo';
import { isMoneyPr } from '@/lib/comparison';
import { saveOffer, saveCompany, addCompany, deleteCompany, uploadLogo, refreshLogos } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Offers' };

export default async function AdminOffers({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const offers = await q(`select * from offers order by visible desc, featured desc, sort, name`);
  const cut = await getSetting<number>('default_cut_bps');
  const tokens = (await getSetting<string[]>('owner_name_tokens')) ?? [];
  const edit = offers.find((o: any) => o.id === sp.edit);
  const companies = edit ? await q(`select c.*, l.status logo_status, l.source logo_source from offer_companies c left join company_logos l on l.domain = lower(c.domain)
    where c.offer_id=$1 order by c.visible desc, c.sort, c.company`, [edit.id]) : [];
  const counts = new Map((await q(`select offer_id, count(*) filter (where visible)::int n from offer_companies group by offer_id`)).map((r: any) => [r.offer_id, r.n]));
  const reqs = new Map((await q(`select offer_id, count(distinct partner_id)::int n from offer_access_requests where status in ('requested','applied') group by offer_id`)).map((r: any) => [r.offer_id, r.n]));
  // Same rule as SQL offer_link_safe(): admin decision wins; otherwise anything on money.com needs review.
  const linkSafe = (o: any) => o.link_safe ?? !/(^|\.|\/\/)([a-z0-9-]+\.)*money\.com/i.test(o.destination_url ?? '');
  // Comparison mode only works for Money.com /pr/ links (lib/comparison.ts isMoneyPr); any other URL routes direct.
  const comparison = (o: any) => o.destination_mode === 'comparison' && isMoneyPr(o.destination_url);
  // A URL that trips the owner-name guard (saved via "Save anyway") needs review until an admin confirms it.
  const leaks = (o: any) => o.link_safe !== true && (ownerNameLeak(o.destination_url, tokens).length > 0 || looksLikePersonalLandingPage(o.destination_url));
  const review = offers.filter((o: any) => o.destination_url && !o.redirect_to_offer_id && !comparison(o) && (!linkSafe(o) || leaks(o)));
  // Retired offers (now pointing to another offer) are kept out of the main list; old links still work.
  const live = offers.filter((o: any) => !o.redirect_to_offer_id);
  const retired = offers.filter((o: any) => o.redirect_to_offer_id);
  const replacement = (o: any) => offers.find((x: any) => x.id === o.redirect_to_offer_id)?.name ?? 'another offer';
  const pct = (v: any) => (v == null ? '' : String(Number(v)));
  const lines = (a: string[] | null) => (a ?? []).join('\n');
  return (
    <>
      <PageHead title="Offers" sub="AdsByMoney calls these campaigns. Paste each campaign's tracking link from AdsByMoney to make it live. Creators only ever see what they earn." />
      {sp.saved && <p className="mb-4 rounded-xl bg-aqua/50 px-4 py-2 text-sm">Saved. Links update within 30 seconds.</p>}
      {sp.logos && <p className="mb-4 rounded-xl bg-aqua/50 px-4 py-2 text-sm">Refreshing logos in the background. Reload in a minute.</p>}
      {sp.error === 'logo' && <p role="alert" className="mb-4 rounded-xl bg-[#fde2df] px-4 py-2 text-sm text-bad">Upload a PNG, JPEG, WebP or GIF up to 300 KB.</p>}
      <section id="review" className="card mb-6 border border-bad/30">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Link review <span className="ml-1 text-sm font-normal text-muted">{review.length ? (() => { const paused = review.filter((o: any) => !linkSafe(o)).length; return `${review.length} offer${review.length === 1 ? '' : 's'} to review${paused ? ` · ${paused} paused for creators` : ''}`; })() : 'all clear'}</span></h2>
          <p className="max-w-xl text-xs text-muted">AdsByMoney comparison pages can print your name. Offers in comparison mode route creators through our own branded page instead. Direct-mode offers need a link you confirm as a direct brand link; until then their links show “being upgraded”.</p>
        </div>
        {review.length ? (
          <ul className="mt-4 divide-y divide-line/10">
            {review.map((o: any) => {
              const c = o.link_check as any;
              return (
                <li key={o.id} className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="font-medium">{o.name} <Pill tone="warn">May show your name — replace with a direct brand link</Pill></div>
                    <div className="truncate font-mono text-xs text-muted">{o.destination_url}</div>
                    {c && <div className={`mt-1 text-xs ${c.safe ? 'text-good' : 'text-bad'}`}>{c.safe ? 'Check passed' : 'Check failed'}{c.hits?.length ? ` — found: ${c.hits.join(', ')}` : ''}{c.error ? ` — ${c.error}` : ''} · lands on <span className="font-mono">{(() => { try { return new URL(c.final_url).host + new URL(c.final_url).pathname.slice(0, 40); } catch { return c.final_url; } })()}</span> · {new Date(c.at).toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }) + ' PT'}</div>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <form action={checkOfferLink}><input type="hidden" name="id" value={o.id} /><button className="btn-ghost btn-sm" title="Opens the link once from our server (counts as one click on the network)">Check link</button></form>
                    <form action={confirmOfferLink}><input type="hidden" name="id" value={o.id} /><button className="btn-primary btn-sm">Confirmed: direct brand link (no name)</button></form>
                    <Link href={`?edit=${o.id}`} className="btn-ghost btn-sm">Paste new link</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="mt-3 text-sm text-good">Every live offer uses a confirmed direct brand link.</p>}
      </section>
      {edit && (
        <form action={saveOffer} className="card mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <input type="hidden" name="id" value={edit.id} />
          <div className="lg:col-span-2 flex items-center justify-between"><h2 className="text-lg font-semibold">Edit: {edit.name}</h2><Link href="/admin/offers" className="text-sm text-muted">Close</Link></div>
          {sp.error === 'leak' && <p role="alert" className="lg:col-span-2 rounded-xl bg-[#fde2df] px-4 py-3 text-sm text-bad"><b>This link would show your name to visitors.</b> {OPAQUE_LINK_HINT} Tick the box below only if you are sure.</p>}
          {sp.error === 'url' && <p role="alert" className="lg:col-span-2 text-sm text-bad">That is not a valid http(s) URL.</p>}
          {sp.error === 'money' && <p role="alert" className="lg:col-span-2 text-sm text-bad">Enter dollar amounts like 700 or 12.50.</p>}
          <Field label="Name"><input name="name" className="input" defaultValue={edit.name} required /></Field>
          <Field label="AdsByMoney campaign name" hint="Matches the Campaign column in CSV exports."><input name="network_campaign" className="input" defaultValue={edit.network_campaign ?? ''} /></Field>
          <Field label="Destination (AdsByMoney tracking link)" hint="Use the secure.money.com/pr/... link AdsByMoney gives you. Tracking for each creator is added automatically."><input name="destination_url" className="input font-mono text-sm" defaultValue={edit.destination_url} placeholder="https://secure.money.com/pr/..." /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Vertical"><input name="vertical" className="input" defaultValue={edit.vertical} /></Field><Field label="Payout type"><input name="payout_type" className="input" defaultValue={edit.payout_type} /></Field></div>
          <Field label="Gross payout per conversion ($)" hint={`Partners at 30% see ${fmt(netFor(edit.gross_payout_cents, 3000))}; at 25% see ${fmt(netFor(edit.gross_payout_cents, 2500))}.`}><input name="gross" className="input" defaultValue={(edit.gross_payout_cents / 100).toFixed(2)} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Est. EPC low ($)"><input name="epc_low" className="input" defaultValue={edit.epc_low_cents != null ? (edit.epc_low_cents / 100).toFixed(2) : ''} /></Field><Field label="Est. EPC high ($)"><input name="epc_high" className="input" defaultValue={edit.epc_high_cents != null ? (edit.epc_high_cents / 100).toFixed(2) : ''} /></Field></div>
          <div className="flex flex-wrap gap-4 text-sm lg:col-span-2">
            <label className="flex items-center gap-2"><input type="checkbox" name="estimate" defaultChecked={edit.payout_is_estimate} className="accent-[#5B2EFF]" />Payout is an estimate (shown as &quot;est.&quot;, never on the public site)</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="visible" defaultChecked={edit.visible} className="accent-[#5B2EFF]" />Visible to partners</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked={edit.featured} className="accent-[#5B2EFF]" />Featured</label>
            {sp.error === 'leak' && <label className="flex items-center gap-2 text-bad"><input type="checkbox" name="confirm_leak" className="accent-[#B42318]" />Save anyway</label>}
          </div>
          <Field label="Network status" hint="Request = you are not approved for this on AdsByMoney yet. Creators see Request access; when you set it live with a link, everyone who asked is notified automatically.">
            <select name="network_status" className="input" defaultValue={edit.network_status ?? 'live'}><option value="live">Live: approved on the network</option><option value="request">Request: not approved yet</option></select>
          </Field>
          <Field label="What counts as a conversion"><input name="conversion_event" className="input" defaultValue={edit.conversion_event} /></Field>
          <Field label="Monthly cap (optional)"><input name="monthly_cap" className="input" defaultValue={edit.monthly_cap ?? ''} /></Field>
          <Field label="Key points (one per line)"><textarea name="key_points" className="input min-h-[90px] py-2 text-sm" defaultValue={lines(edit.key_points)} /></Field>
          <Field label="Hooks (one per line)"><textarea name="hooks" className="input min-h-[90px] py-2 text-sm" defaultValue={lines(edit.hooks)} /></Field>
          <Field label="Best traffic (one per line)"><textarea name="best_traffic" className="input min-h-[70px] py-2 text-sm" defaultValue={lines(edit.best_traffic)} /></Field>
          <Field label="Not allowed (one per line)"><textarea name="banned_traffic" className="input min-h-[70px] py-2 text-sm" defaultValue={lines(edit.banned_traffic)} /></Field>
          <Field label="Rules"><textarea name="rules" className="input min-h-[70px] py-2 text-sm" defaultValue={edit.rules} /></Field>
          <Field label="Required disclosure"><textarea name="disclosure" className="input min-h-[70px] py-2 text-sm" defaultValue={edit.disclosure} /></Field>
          <div className="lg:col-span-2"><button className="btn-primary">Save offer</button></div>
        </form>
      )}
      {edit && (
        <section id="companies" className="card mb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-semibold">Companies in {edit.name}</h2><p className="text-sm text-muted">Gross is what the network pays you. Partners only see net. Edited rows are never overwritten by the payout sheet.</p></div>
            <form action={refreshLogos}><input type="hidden" name="back" value={`/admin/offers?edit=${edit.id}&logos=1`} /><button className="btn-ghost btn-sm">Refresh logos</button></form>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="table"><thead><tr><th>Company</th><th>Action</th><th className="text-right">Gross $</th><th className="text-right">Rev share %</th><th className="text-right">Net 30% / 25%</th><th>Flags</th><th></th></tr></thead>
              <tbody>{companies.map((c: any) => (
                <tr key={c.id} className={c.visible ? '' : 'opacity-50'}>
                  <td colSpan={7} className="p-0">
                    <form action={saveCompany} className="grid grid-cols-[minmax(180px,1.4fr)_1fr_90px_90px_150px_auto_auto] items-center gap-2 px-3 py-2">
                      <input type="hidden" name="id" value={c.id} /><input type="hidden" name="offer_id" value={edit.id} />
                      <div className="flex items-center gap-2"><CompanyLogo domain={c.domain} name={c.company} size={30} /><div className="min-w-0"><input name="company" className="input h-8 text-sm" defaultValue={c.company} /><input name="domain" className="input mt-1 h-7 font-mono text-xs" defaultValue={c.domain} placeholder="domain.com" /></div></div>
                      <input name="action" className="input h-8 text-sm" defaultValue={c.action} />
                      <input name="gross" className="input h-8 text-right text-sm" defaultValue={c.gross_payout_cents != null ? (c.gross_payout_cents / 100).toFixed(2) : ''} />
                      <input name="pct" className="input h-8 text-right text-sm" defaultValue={pct(c.revshare_pct)} />
                      <div className="num text-right text-xs">{c.gross_payout_cents != null ? `${fmt(netFor(c.gross_payout_cents, 3000))} / ${fmt(netFor(c.gross_payout_cents, 2500))}` : c.revshare_pct != null ? `${(Number(c.revshare_pct) * 0.7).toFixed(2)}% / ${(Number(c.revshare_pct) * 0.75).toFixed(2)}%` : '—'}</div>
                      <div className="flex gap-2 text-xs"><label className="flex items-center gap-1"><input type="checkbox" name="visible" defaultChecked={c.visible} className="accent-[#5B2EFF]" />show</label><label className="flex items-center gap-1"><input type="checkbox" name="featured" defaultChecked={c.featured} className="accent-[#5B2EFF]" />feature</label>{c.source === 'admin' && <Pill>edited</Pill>}</div>
                      <button className="btn-ghost btn-sm">Save</button>
                    </form>
                    <div className="flex flex-wrap items-center gap-3 px-3 pb-2 text-xs text-muted">
                      <span>Logo: {c.logo_status === 'ok' ? `cached (${c.logo_source})` : c.logo_status ?? 'not fetched yet'}</span>
                      <form action={uploadLogo} className="flex items-center gap-2"><input type="hidden" name="offer_id" value={edit.id} /><input type="hidden" name="domain" value={c.domain} /><input type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/gif" className="text-xs" /><button className="btn-ghost btn-sm">Upload logo</button></form>
                      {c.visible && <form action={deleteCompany}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="offer_id" value={edit.id} /><button className="text-bad underline">Remove</button></form>}
                    </div>
                  </td>
                </tr>
              ))}</tbody></table>
          </div>
          <form action={addCompany} className="mt-4 grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr_90px_90px_auto]">
            <input type="hidden" name="offer_id" value={edit.id} />
            <input name="company" className="input" placeholder="Company" required /><input name="domain" className="input font-mono text-sm" placeholder="domain.com" />
            <input name="action" className="input" placeholder="Action (CPA, Lead…)" /><input name="gross" className="input" placeholder="Gross $" /><input name="pct" className="input" placeholder="Rev %" />
            <button className="btn-primary btn-sm">Add company</button>
          </form>
        </section>
      )}
      <div className="card overflow-x-auto">
        <table className="table"><thead><tr><th>Offer</th><th>Status</th><th className="text-right">Gross</th><th className="text-right">Partner net ({Number(cut ?? DEFAULT_CUT_BPS) / 100}% cut)</th><th>EPC</th><th>Link</th><th></th></tr></thead>
          <tbody>{live.map((o: any) => {
            return <tr key={o.id}><td className="font-medium"><Link href={`?edit=${o.id}`} className="hover:text-uv">{o.name}</Link><div className="text-xs text-muted">{o.network_campaign ?? o.vertical}</div></td>
              <td><div className="flex min-w-[10rem] max-w-[17rem] flex-wrap gap-1">{o.network_status === 'request' ? <Pill tone="warn">not approved yet</Pill> : null}{o.visible ? <Pill tone="good">live</Pill> : <Pill>hidden</Pill>}{counts.get(o.id) ? <Pill>{counts.get(o.id)} {counts.get(o.id) === 1 ? 'company' : 'companies'}</Pill> : null}{reqs.get(o.id) ? <Pill tone="uv">{reqs.get(o.id)} {reqs.get(o.id) === 1 ? 'request' : 'requests'}</Pill> : null}{o.featured && <Pill tone="uv">featured</Pill>}{o.payout_is_estimate ? <Pill tone="warn">est.</Pill> : <Pill tone="good">confirmed</Pill>}</div></td>
              <td className="num text-right">{fmt(o.gross_payout_cents)}</td><td className="num text-right">{fmt(netFor(o.gross_payout_cents, cut))}</td>
              <td className="num text-xs">{o.epc_low_cents != null ? `${fmt(o.epc_low_cents, { cents: true })}–${fmt(o.epc_high_cents, { cents: true })}` : '—'}</td>
              <td className="text-xs">{o.redirect_to_offer_id ? <span className="text-muted">Retired → redirects</span> : comparison(o) ? <span className="text-uv">Comparison page (branded)</span> : o.destination_url ? (leaks(o) || !linkSafe(o) ? <span className="text-bad">Needs review</span> : <span className="text-good">Direct · safe</span>) : <span className="text-muted">Missing</span>}</td>
              <td><Link href={`?edit=${o.id}`} className="btn-ghost btn-sm">Edit</Link></td></tr>;
          })}</tbody></table>
      </div>
      {retired.length > 0 && (
        <details className="card mt-6">
          <summary className="cursor-pointer text-sm font-medium">Retired offers ({retired.length})</summary>
          <p className="mt-2 text-sm text-muted">Creators no longer see these. Anyone who clicks an old link lands on the offer shown instead, and past earnings are kept.</p>
          <ul className="mt-3 divide-y divide-line/10 text-sm">{retired.map((o: any) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-medium">{o.name}</span> <span className="text-muted">→ {replacement(o)}</span></span><Link href={`?edit=${o.id}`} className="btn-ghost btn-sm">Edit</Link></li>
          ))}</ul>
        </details>
      )}
    </>
  );
}
