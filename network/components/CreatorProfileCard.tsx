import { Pill } from '@/components/ui';
import SafeImg from '@/components/SafeImg';
import { PLATFORMS } from '@/lib/creator-profile';
import { partnerOnboardingStep } from '@/components/InviteCreator';

const n = (v: number | null | undefined) => (v == null ? '—' : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1)}k` : String(v));

/** Admin partner card: who the creator is, where they post, who they reach, and onboarding status. */
export default function CreatorProfileCard({ p }: { p: any }) {
  const pr = p.profile ?? {};
  const socials: any[] = p.socials ?? [];
  const ob = partnerOnboardingStep(p.status, p.onboarding);
  const label = (id: string) => PLATFORMS.find((x) => x.id === id)?.label ?? id;
  const row = (k: string, v: unknown) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-muted">{k}</dt><dd className="text-right">{Array.isArray(v) ? v.join(', ') : String(v)}</dd></div>);
  return (
    <div className="card mt-6">
      <div className="flex flex-wrap items-center gap-4">
        <SafeImg src={`/api/avatar/${p.id}`} alt="" width={64} height={64} className="h-16 w-16 rounded-full border border-line/10 object-cover"
          fallback={<span aria-hidden className="grid h-16 w-16 place-items-center rounded-full border border-line/10 bg-ink text-xl font-semibold text-iris">{(p.display_name || 'N')[0].toUpperCase()}</span>} />
        <div className="min-w-0 flex-1">
          <div className="label">Creator profile</div>
          <div className="mt-1 font-semibold">{pr.legal_name || p.display_name}{pr.legal_name && pr.legal_name !== p.display_name ? <span className="text-muted"> · goes by {p.display_name}</span> : null}</div>
          <div className="text-xs text-muted">{[pr.phone, pr.state ? `${pr.state}, ${pr.country}` : pr.country].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="flex items-center gap-2"><Pill tone={ob.done === ob.total ? 'good' : 'uv'}>{ob.label}</Pill>
          {p.onboarding?.last_activity_at && <span className="text-xs text-muted">last active {new Date(p.onboarding.last_activity_at).toLocaleDateString('en-US')}</span>}</div>
      </div>
      {socials.length > 0 && (
        <div className="mt-4 overflow-x-auto"><table className="table text-sm"><thead><tr><th>Platform</th><th>Handle</th><th className="num">Followers</th><th className="num">Avg views</th></tr></thead>
          <tbody>{socials.map((s) => <tr key={s.platform + s.handle}><td>{label(s.platform)}{pr.primary_platform === s.platform ? <span className="ml-2 text-xs text-uv">primary</span> : null}</td>
            <td>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="text-uv underline">{s.platform === 'other' ? s.url : `@${s.handle}`}</a> : s.handle}</td>
            <td className="num">{n(s.followers)}</td><td className="num">{n(s.avg_views)}</td></tr>)}</tbody></table></div>
      )}
      <dl className="mt-4 grid gap-x-8 sm:grid-cols-2">
        {row('Niche', pr.niche)}{row('Audience age', pr.audience_age)}{row('Audience location', pr.audience_location)}{row('Interests', pr.interests)}
        {row('Creates', pr.content_styles)}{row('Experience', pr.experience)}{row('Networks used', pr.networks_used)}{row('Offer categories', pr.offer_categories)}
        {row('Hours / week', pr.hours_per_week)}{row('90-day goal', pr.goal_90d)}
        {row('Agreement signed', p.onboarding?.agreement?.signed_at ? new Date(p.onboarding.agreement.signed_at).toLocaleString('en-US') : null)}
      </dl>
    </div>
  );
}
