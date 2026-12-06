import { redirect } from 'next/navigation';
import { requireAdmin, audit } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { recordOutsideIncome, importHouseMonth, houseMonthSummary, houseMonthImported } from '@/lib/outside-income';
import { AdminHead } from '@/components/admin/kit';
import { Field } from '@/components/ui';
import { parseDollars, fmt } from '@/lib/money';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Outside income' };

/**
 * Owner-only: record income earned on another network (e.g. MaxBounty) in the owner's own creator portal.
 * Rows are flagged is_demo so they never touch network totals, insights, the AdsByMoney day sync or payouts
 * owed; raw.external marks them so the demo wipe keeps them. Visible only in the owner's portal.
 */
async function addOutsideIncome(fd: FormData) {
  'use server';
  const admin = await requireAdmin();
  const me = await one<{ id: string }>(`select id from partners where user_id=$1 and is_owner`, [admin.id]);
  if (!me) redirect('/admin/my-portal');
  const network = String(fd.get('network') ?? '').trim().slice(0, 40) || 'Outside network';
  const month = String(fd.get('month') ?? '');
  const offerSlug = String(fd.get('offer') ?? '');
  const clicks = Math.floor(Number(fd.get('clicks')));
  const conversions = Math.floor(Number(fd.get('conversions')));
  let total: number;
  try { total = parseDollars(String(fd.get('amount') ?? '')); } catch { redirect('/admin/my-portal/outside-income?error=amount'); }
  if (!/^\d{4}-\d{2}$/.test(month) || !(clicks > 0 && clicks <= 100000) || !(conversions >= 0 && conversions <= clicks) || !(total! >= 0) || (total! > 0) !== (conversions > 0))
    redirect('/admin/my-portal/outside-income?error=input');
  const offer = await one<{ id: string }>(`select id from offers where slug=$1`, [offerSlug]);
  if (!offer) redirect('/admin/my-portal/outside-income?error=offer');
  const key = `ext:${network.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${month}:${offerSlug}`;
  if (await one(`select 1 from conversions where dedupe_key like $1 limit 1`, [`${key}:%`])) redirect('/admin/my-portal/outside-income?error=dup');
  // Clicks-only entries (no money) are guarded by an identical-entry check on the clicks themselves.
  if (conversions === 0 && await one(`select 1 from clicks where partner_id=$1 and offer_id=$2 and utm->>'external'=$3 and to_char(ts at time zone report_tz(), 'YYYY-MM')=$4 limit 1`, [me!.id, offer!.id, network, month])) redirect('/admin/my-portal/outside-income?error=dup');

  await recordOutsideIncome({ partnerId: me!.id, offerId: offer!.id, network, month, clicks, conversions, totalCents: total!, key, adminId: admin.id, adminEmail: admin.email });
  await audit(admin, 'owner.outside_income', me!.id, { network, month, offer: offerSlug, clicks, conversions, total: total! });
  redirect(`/admin/my-portal/outside-income?done=${total!}`);
}

async function importHouse(fd: FormData) {
  'use server';
  const admin = await requireAdmin();
  const me = await one<{ id: string }>(`select id from partners where user_id=$1 and is_owner`, [admin.id]);
  if (!me) redirect('/admin/my-portal');
  const month = String(fd.get('month') ?? '');
  if (!/^\d{4}-\d{2}$/.test(month)) redirect('/admin/my-portal/outside-income?error=input');
  let sum;
  try { sum = await importHouseMonth({ partnerId: me!.id, month, adminId: admin.id, adminEmail: admin.email }); }
  catch (e: any) { redirect(`/admin/my-portal/outside-income?error=${e?.message === 'dup' ? 'housedup' : 'input'}`); }
  await audit(admin, 'owner.house_income', me!.id, { month, ...sum! });
  redirect(`/admin/my-portal/outside-income?house=${sum!.totalCents}&hclicks=${sum!.clicks}`);
}

export default async function OutsideIncome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const houseMonth = /^\d{4}-\d{2}$/.test(sp.hm ?? '') ? sp.hm! : '2026-11';
  const me = await one<{ id: string }>(`select id from partners where user_id=$1 and is_owner`, [admin.id]);
  const house = await houseMonthSummary(houseMonth);
  const houseDone = me ? await houseMonthImported(me.id, houseMonth) : false;
  const offers = await q<{ slug: string; name: string }>(`select slug, name from offers order by name`);
  const prior = await q<{ reference: string; amount_cents: number }>(`select py.reference, py.amount_cents from payouts py join partners p on p.id=py.partner_id
    where p.is_owner and py.reference like '%(outside income)' order by py.paid_at desc`);
  return (
    <div className="space-y-6">
      <AdminHead title="Outside income" sub="Add money you earned on another network to your own portal only. It never counts toward network totals, the AdsByMoney sync or payouts." />
      {sp.done && <div className="card p-4 text-sm">Added {fmt(Number(sp.done), { cents: true })} to your portal.</div>}
      {sp.house && <div className="card p-4 text-sm">Added your AdsByMoney house traffic: {fmt(Number(sp.house), { cents: true })} · {Number(sp.hclicks).toLocaleString()} clicks.</div>}
      {sp.error && <div className="card p-4 text-sm text-red-300">{sp.error === 'dup' ? 'That month is already recorded for this network and offer.' : sp.error === 'housedup' ? 'That month of AdsByMoney house traffic is already in your portal.' : 'Check the fields and try again.'}</div>}
      <form action={importHouse} className="card p-5 grid gap-3 max-w-xl">
        <div className="text-sm font-semibold">Your own AdsByMoney traffic</div>
        <div className="text-sm text-muted" id="house-summary" data-month={houseMonth} data-total={house.totalCents} data-clicks={house.clicks} data-conversions={house.conversions} data-nooffer={house.noOfferCents} data-noofferclicks={house.noOfferClicks} data-negative={house.negativeRows} data-done={houseDone ? '1' : '0'}>
          {houseMonth}: {fmt(house.totalCents, { cents: true })} · {house.clicks.toLocaleString()} clicks · {house.conversions} conversions{house.noOfferCents > 0 ? ` · ${fmt(house.noOfferCents, { cents: true })} from campaigns with no matching offer` : ''}{houseDone ? ' · already in your portal' : ''}
        </div>
        <input type="hidden" name="month" value={houseMonth} />
        <button className="btn-primary" disabled={houseDone || house.totalCents <= 0}>Copy {houseMonth} into my portal</button>
      </form>
      <form action={addOutsideIncome} className="card p-5 grid gap-4 max-w-xl">
        <Field label="Network"><input name="network" defaultValue="MaxBounty" className="input" required /></Field>
        <Field label="Month"><input name="month" type="month" defaultValue="2026-11" className="input" required /></Field>
        <Field label="Offer"><select name="offer" defaultValue="high-yield-savings" className="input">{offers.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}</select></Field>
        <Field label="Amount earned ($)"><input name="amount" inputMode="decimal" className="input" required /></Field>
        <Field label="Clicks"><input name="clicks" type="number" min={1} className="input" required /></Field>
        <Field label="Conversions"><input name="conversions" type="number" min={0} className="input" required /></Field>
        <button className="btn-primary">Add to my portal</button>
      </form>
      {prior.length > 0 && <div className="card p-5 text-sm space-y-1">{prior.map((p) => <div key={p.reference}>{p.reference}: {fmt(p.amount_cents, { cents: true })}</div>)}</div>}
    </div>
  );
}
