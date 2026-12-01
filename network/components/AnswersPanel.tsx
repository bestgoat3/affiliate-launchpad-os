import type { Section } from '@/lib/creator-answers';

/** Admin-only: every form answer a creator submitted, grouped and readable, with downloads. */
export default function AnswersPanel({ sections, exportQuery }: { sections: Section[]; exportQuery: string }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">Everything this creator has submitted: application, onboarding answers, platforms, agreement, compliance check, and payout/tax status. Visible to owner and admins only.</p>
        <div className="flex gap-2">
          <a className="btn-ghost btn-sm" href={`/admin/answers/export?${exportQuery}&format=csv`}>Download CSV</a>
          <a className="btn-ghost btn-sm" href={`/admin/answers/export?${exportQuery}&format=json`}>Download data file</a>
        </div>
      </div>
      {sections.length === 0 && <div className="card text-sm text-muted">No answers yet.</div>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {sections.map((s) => (
          <section key={s.title} className="card">
            <h2 className="label mb-2">{s.title}</h2>
            <dl className="divide-y divide-line/10">
              {s.fields.map((f) => (
                <div key={f.label} className="grid gap-1 py-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
                  <dt className="text-sm text-muted">{f.label}</dt>
                  <dd className="min-w-0 break-words text-sm">{/^https?:\/\//.test(f.value) ? <a href={f.value} target="_blank" rel="noopener noreferrer nofollow" className="text-uv underline">{f.value}</a> : f.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
