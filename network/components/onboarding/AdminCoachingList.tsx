import Link from '@/components/AppLink';
import { coachingForAdmin } from '@/lib/coaching';
import { fmt } from '@/lib/money';

const when = (d: string) => new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }) + ' PT';

/** Admin: growth calls (all upcoming, or one partner's history), with the creator's questionnaire. */
export default async function AdminCoachingList({ partnerId, title = 'Growth calls' }: { partnerId?: string; title?: string }) {
  const rows = await coachingForAdmin(partnerId);
  if (!rows.length && !partnerId) return null;
  return (
    <section className="card mt-6" aria-label={title} data-testid="admin-coaching">
      <div className="mb-3 flex items-center justify-between"><h2 className="label">{title}</h2><span className="text-xs text-muted">{rows.length} {rows.length === 1 ? 'call' : 'calls'}</span></div>
      {!rows.length ? <p className="text-sm text-muted">No growth calls booked yet.</p> : (
        <ul className="divide-y divide-line/[.07]">
          {rows.map((r: any) => {
            const qn = r.questionnaire ?? {};
            return (
              <li key={r.id} className="grid gap-1 py-3 text-sm sm:grid-cols-[180px_1fr]">
                <div><div className="font-medium">{when(r.starts_at)}</div><div className="text-xs text-muted">{r.status}</div></div>
                <div className="min-w-0">
                  {!partnerId && <Link className="font-medium text-uv hover:underline" href={`/admin/partners/${r.partner_id}`}>{r.display_name}</Link>}
                  <div className="text-muted"><b className="text-fg">Goal:</b> {qn.goal || '—'}{qn.monthly_target ? ` · target ${qn.monthly_target}` : ''}</div>
                  <div className="text-xs text-muted">Platforms: {(qn.platforms ?? []).join(', ') || '—'} · Blockers: {qn.blockers || '—'}</div>
                  {qn.stats && <div className="text-xs text-muted">Last 30 days at booking: {qn.stats.clicks} clicks · {qn.stats.conversions} conversions · {fmt(qn.stats.net_cents)} net</div>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
