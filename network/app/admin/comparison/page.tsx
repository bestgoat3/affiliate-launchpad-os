import { Pill } from '@/components/ui';
import { AdminHead, TableWrap, Banner } from '@/components/admin/kit';
import { requireAdmin } from '@/lib/auth';
import { comparisonStatus } from '@/lib/comparison';
import { setComparisonMode, reResolve } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Comparison pages' };

const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short' }) + ' PT' : 'Not checked yet');

export default async function ComparisonAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const rows = await comparisonStatus();
  return (
    <>
      <AdminHead eyebrow="Offers" title="Comparison pages" sub="Offers whose network link lands on a comparison page open each creator's own branded comparison page instead. Every provider button still goes through the network's tracking with the creator's sub-IDs, so both dashboards count it." />
      {sp.saved && <Banner>Saved.</Banner>}
      {sp.error === 'resolve' && <Banner tone="bad">Couldn&apos;t reach the network just now. The last known result is kept; try again in a minute.</Banner>}
      {sp.error === '1' && <Banner tone="bad">Something was missing. Try again.</Banner>}
      <TableWrap>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted"><th className="p-3">Offer</th><th className="p-3">Detected</th><th className="p-3">Mode</th><th className="p-3">Last checked</th><th className="p-3" /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.offer_id} className="border-t border-line/[0.07]">
                <td className="p-3 font-medium">{r.name}<div className="text-xs text-muted">/{r.slug}</div></td>
                <td className="p-3">{r.resolved === 'comparison' ? <Pill tone="uv">Comparison page</Pill> : r.resolved === 'direct' ? <Pill tone="good">Direct to brand</Pill> : <Pill tone="warn">Unknown</Pill>}</td>
                <td className="p-3">
                  <form action={setComparisonMode} className="flex items-center gap-2">
                    <input type="hidden" name="offer_id" value={r.offer_id} />
                    <select name="mode" defaultValue={r.explicit ?? 'auto'} className="input h-9 py-0 text-sm" aria-label={`Mode for ${r.name}`}>
                      <option value="auto">Automatic</option><option value="comparison">Always branded page</option><option value="direct">Always direct</option>
                    </select>
                    <button className="btn-ghost btn-sm">Save</button>
                  </form>
                </td>
                <td className="p-3 text-muted">{when(r.resolved_at)}</td>
                <td className="p-3"><form action={reResolve}><input type="hidden" name="offer_id" value={r.offer_id} /><button className="btn-ghost btn-sm">Check now</button></form></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="p-6 text-center text-muted">No network-hosted offer links yet.</td></tr>}
          </tbody>
        </table>
      </TableWrap>
      <p className="mt-4 text-xs text-muted">&quot;Always direct&quot; only sends visitors to links confirmed safe on the Offers page; otherwise they see a &quot;Link being upgraded&quot; page. Checked automatically once a day. The network page address itself is never shown or sent to anyone&apos;s browser.</p>
    </>
  );
}
