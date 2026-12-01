import { notFound } from 'next/navigation';
import { Aurora, Logo } from '@/components/ui';
import { brand } from '@/lib/settings';
import { openMediaKit, compact, type BrandSafeMetrics } from '@/lib/insights';
import { BarList, WeekBars } from '@/components/insights/Viz';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Network report', robots: { index: false, follow: false } };

const num = (v: number) => v.toLocaleString('en-US');
const growthText = (v: number | null) => (v == null ? 'New' : `${v >= 0 ? '+' : ''}${v}%`);

export default async function MediaKit({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const kit = await openMediaKit(token);
  if (!kit) notFound();
  const b = await brand();
  const m: BrandSafeMetrics = kit.metrics;
  const created = new Date(kit.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' });

  return (
    <div className="min-h-screen print:bg-white">
      <div className="print:hidden"><Aurora dense /></div>
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <Logo name={b.name} />
        <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted print:hidden">Partner report</span>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 pb-20">
        {/* Cover */}
        <section className="overflow-hidden rounded-[28px] bg-ink p-7 text-pearl shadow-[0_30px_80px_-40px_rgba(14,11,26,.6)] sm:p-10 print:break-after-page">
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-pearl/60">{m.period} · prepared {created}</div>
          <h1 className="mt-4 max-w-3xl text-[34px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[52px]">{kit.title}</h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-pearl/75">
            A vetted network of finance creators driving high-intent traffic to banking, business formation, lending and credit offers, with FTC-compliant disclosure on every post and click-level tracking end to end.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Active creators', num(m.creators.active)],
              ['Combined audience', compact(m.audience.combined_followers)],
              ['Clicks', num(m.performance.clicks)],
              ['Conversion rate', `${m.performance.conversion_rate}%`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-pearl/10 bg-pearl/5 p-4">
                <div className="text-[11px] uppercase tracking-[0.14em] text-pearl/55">{k}</div>
                <div className="num mt-2 text-[28px] font-semibold tracking-[-0.03em]">{v}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Snapshot */}
        <section className="glass grid gap-6 p-6 sm:grid-cols-3 sm:p-8">
          <div>
            <div className="label">Performance</div>
            <ul className="mt-3 space-y-2 text-[14px]">
              <li className="flex justify-between"><span>Clicks</span><b className="num">{num(m.performance.clicks)}</b></li>
              <li className="flex justify-between"><span>Unique visitors</span><b className="num">{num(m.performance.unique_clicks)}</b></li>
              <li className="flex justify-between"><span>Conversions</span><b className="num">{num(m.performance.conversions)}</b></li>
              <li className="flex justify-between"><span>Conversion rate</span><b className="num">{m.performance.conversion_rate}%</b></li>
              <li className="flex justify-between"><span>Producing creators</span><b className="num">{num(m.creators.producing)}</b></li>
            </ul>
          </div>
          <div>
            <div className="label">Momentum</div>
            <ul className="mt-3 space-y-2 text-[14px]">
              <li className="flex justify-between"><span>Clicks, week over week</span><b className="num">{growthText(m.growth.clicks_wow)}</b></li>
              <li className="flex justify-between"><span>Conversions, week over week</span><b className="num">{growthText(m.growth.conversions_wow)}</b></li>
              <li className="flex justify-between"><span>Clicks, last 4 weeks</span><b className="num">{growthText(m.growth.clicks_mom)}</b></li>
              <li className="flex justify-between"><span>Conversions, last 4 weeks</span><b className="num">{growthText(m.growth.conversions_mom)}</b></li>
            </ul>
          </div>
          <div>
            <div className="label">Trust & compliance</div>
            <ul className="mt-3 space-y-2 text-[14px]">
              <li className="flex justify-between"><span>Signed partner agreement</span><b className="num">{m.compliance.agreements_signed_pct}%</b></li>
              <li className="flex justify-between"><span>Passed FTC disclosure check</span><b className="num">{m.compliance.disclosure_quiz_pass_pct}%</b></li>
              <li className="text-[12.5px] text-muted">Every creator is vetted by hand. Incentivized traffic, brand bidding and misleading claims are prohibited.</li>
            </ul>
          </div>
        </section>

        <section className="grid gap-6 sm:grid-cols-2">
          <div className="glass p-6">
            <div className="label">Audience</div>
            <h2 className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">{compact(m.audience.combined_followers)} combined followers</h2>
            <p className="text-[12.5px] text-muted">Self-reported by creators at onboarding. Avg. views per post: {compact(m.audience.combined_avg_views)} combined.</p>
            <div className="mt-4"><BarList icons format={compact} rows={m.audience.by_platform.map((p) => ({ label: p.label, key: p.label.toLowerCase(), value: p.followers }))} empty="Audience details coming soon." /></div>
          </div>
          <div className="glass p-6">
            <div className="label">Traffic sources</div>
            <h2 className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">Where the clicks come from</h2>
            <div className="mt-4"><BarList icons format={(v) => `${v}%`} rows={m.traffic_sources.map((s) => ({ label: s.label, key: s.label.toLowerCase(), value: s.share, note: `${s.conversion_rate}% CVR` }))} empty="Traffic data coming soon." /></div>
          </div>
        </section>

        <section className="glass p-6 sm:p-8">
          <div className="label">Performance by vertical</div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-[14px]">
              <thead><tr className="text-left text-muted"><th className="py-2 font-medium">Vertical</th><th className="py-2 text-right font-medium">Clicks</th><th className="py-2 text-right font-medium">Conversions</th><th className="py-2 text-right font-medium">Conv. rate</th></tr></thead>
              <tbody>{m.verticals.map((v) => <tr key={v.vertical} className="border-t border-line/10"><td className="py-2 font-medium">{v.vertical}</td><td className="num text-right">{num(v.clicks)}</td><td className="num text-right">{num(v.conversions)}</td><td className="num text-right">{v.conversion_rate}%</td></tr>)}
                {!m.verticals.length && <tr><td colSpan={4} className="py-6 text-center text-muted">Vertical results will appear as campaigns run.</td></tr>}</tbody>
            </table>
          </div>
          {m.weekly.some((w) => w.clicks > 0) && <div className="mt-6"><div className="label mb-3">Weekly clicks (conversions on top)</div><WeekBars weeks={m.weekly} /></div>}
        </section>

        <section className="grid gap-6 sm:grid-cols-2">
          <div className="glass p-6">
            <div className="label">Devices & geography</div>
            <div className="mt-4"><BarList format={(v) => `${v}%`} rows={m.devices.map((d) => ({ label: d.label, value: d.share }))} empty="Coming soon." /></div>
            <div className="mt-4"><BarList format={(v) => `${v}%`} rows={m.top_geos.map((g) => ({ label: g.label, value: g.share }))} empty="" /></div>
          </div>
          <div className="glass p-6">
            <div className="label">Case studies</div>
            {m.top_creators?.length ? (
              <ul className="mt-4 space-y-3">{m.top_creators.map((c) => (
                <li key={c.label} className="rounded-2xl border border-line/10 p-4">
                  <div className="flex items-center justify-between"><b>{c.label}</b><span className="text-[12.5px] text-muted">{c.platform} · {c.audience} audience</span></div>
                  <div className="num mt-1 text-[13px] text-muted">{num(c.clicks)} clicks · {num(c.conversions)} conversions</div>
                </li>))}</ul>
            ) : <p className="mt-4 text-[14px] text-muted">Anonymized creator case studies are available on request.</p>}
          </div>
        </section>

        <section className="overflow-hidden rounded-[28px] bg-ink p-7 text-pearl sm:p-10">
          <div className="label !text-pearl/60">Why partner with {b.name}</div>
          <ul className="mt-4 grid gap-4 text-[15px] sm:grid-cols-3">
            <li><b className="block text-pearl">Intent, not impressions</b><span className="text-pearl/70">Creators who teach money to audiences that act on it.</span></li>
            <li><b className="block text-pearl">Compliance first</b><span className="text-pearl/70">Signed agreements, disclosure checks and quality review on every partner.</span></li>
            <li><b className="block text-pearl">Transparent tracking</b><span className="text-pearl/70">Click-level attribution with sub-IDs, reconciled daily.</span></li>
          </ul>
          <a href={`mailto:${b.support_email}?subject=${encodeURIComponent(`Partnership: ${kit.title}`)}`} className="mt-8 inline-flex rounded-full bg-pearl px-6 py-3 font-semibold text-ink">Talk to the partnerships team · {b.support_email}</a>
        </section>
        <p className="text-center text-[11.5px] text-muted">Figures are rounded and aggregated. Audience counts are self-reported by creators. Report valid until {new Date(kit.expires_at).toLocaleDateString('en-US', { timeZone: 'UTC' })}.</p>
      </main>
    </div>
  );
}
