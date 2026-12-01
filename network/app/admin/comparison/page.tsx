import { Pill } from '@/components/ui';
import { AdminHead, TableWrap, Banner, EmptyState } from '@/components/admin/kit';
import { requireAdmin } from '@/lib/auth';
import { comparisonStatus, startLpCheck } from '@/lib/comparison';
import { setComparisonMode, reResolve } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Comparison pages' };

type Row = Awaited<ReturnType<typeof comparisonStatus>>[number];

const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' PT' : null);

function Detected({ r }: { r: Row }) {
  if (r.resolved === 'comparison') return <Pill tone="uv">Comparison page</Pill>;
  if (r.resolved === 'direct') return <Pill tone="good">Goes straight to the brand</Pill>;
  if (r.checking) return <Pill>Checking now…</Pill>;
  return <Pill tone="warn">Couldn&apos;t check yet</Pill>;
}

function ModeForm({ r }: { r: Row }) {
  return (
    <form action={setComparisonMode} className="flex items-center gap-2">
      <input type="hidden" name="offer_id" value={r.offer_id} />
      <select name="mode" defaultValue={r.explicit ?? 'auto'} className="input h-9 min-w-0 flex-1 py-0 text-sm" aria-label={`Setting for ${r.name}`}>
        <option value="auto">Automatic (recommended)</option><option value="comparison">Always our branded page</option><option value="direct">Always straight to the brand</option>
      </select>
      <button className="btn-ghost btn-sm shrink-0">Save</button>
    </form>
  );
}

function CheckForm({ r }: { r: Row }) {
  return <form action={reResolve}><input type="hidden" name="offer_id" value={r.offer_id} /><button className="btn-ghost btn-sm whitespace-nowrap">Check again</button></form>;
}

export default async function ComparisonAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  // Offers never checked (new, or their link just changed) are checked in the background: the page never waits for it.
  startLpCheck();
  const rows = await comparisonStatus();
  const checking = rows.some((r) => r.checking);
  return (
    <>
      {checking && <meta httpEquiv="refresh" content="15" />}
      <AdminHead eyebrow="Offers" title="Comparison pages"
        sub="Some AdsByMoney links open a page that compares several companies. For those, each creator gets their own branded comparison page instead, and every company button still counts for the creator and for you. We check every offer automatically each day and whenever its link changes, so there is nothing to do here unless you want to override one." />
      {sp.saved && <Banner>Saved.</Banner>}
      {sp.error === 'resolve' && <Banner tone="bad">AdsByMoney didn&apos;t answer just now. We kept the last result and will try again automatically.</Banner>}
      {sp.error === '1' && <Banner tone="bad">Something was missing. Try again.</Banner>}
      {checking && <Banner tone="info">Checking your offers now. This page refreshes by itself in a few seconds.</Banner>}

      {!rows.length ? <EmptyState icon="spark" title="No AdsByMoney offer links yet" body="Offers show up here once they have an AdsByMoney link." /> : (
        <>
          {/* Phones: one card per offer. */}
          <ul className="space-y-3 sm:hidden">
            {rows.map((r) => (
              <li key={r.offer_id} className="rounded-xl2 border border-white/70 bg-card/60 p-4 shadow-glass backdrop-blur-xl [[data-theme=dark]_&]:border-white/[.08]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><div className="font-medium">{r.name}</div><div className="truncate text-xs text-muted">/{r.slug}</div></div>
                  <div className="shrink-0"><Detected r={r} /></div>
                </div>
                <div className="mt-3"><ModeForm r={r} /></div>
                <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted">
                  <span>{when(r.resolved_at) ? `Checked ${when(r.resolved_at)}` : r.checking ? 'Checking now' : 'Not checked yet'}</span>
                  <CheckForm r={r} />
                </div>
              </li>
            ))}
          </ul>
          {/* Tablets and up: a table. */}
          <div className="hidden sm:block">
            <TableWrap>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-muted"><th className="p-3">Offer</th><th className="p-3">Where the link goes</th><th className="p-3">Setting</th><th className="p-3">Last checked</th><th className="p-3" /></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.offer_id} className="border-t border-line/[0.07]">
                      <td className="p-3 font-medium">{r.name}<div className="text-xs font-normal text-muted">/{r.slug}</div></td>
                      <td className="p-3"><Detected r={r} /></td>
                      <td className="p-3"><ModeForm r={r} /></td>
                      <td className="whitespace-nowrap p-3 text-muted">{when(r.resolved_at) ?? (r.checking ? 'Checking now' : 'Not yet')}</td>
                      <td className="p-3"><CheckForm r={r} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </div>
        </>
      )}
      <p className="mt-4 text-xs text-muted">&quot;Always straight to the brand&quot; only works for links you have confirmed on the Offers page; until then, visitors see a short &quot;link being upgraded&quot; page. Retired offers that now point to another offer are not listed. The AdsByMoney page address is never shown to anyone.</p>
    </>
  );
}
