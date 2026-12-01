import { getSetting } from '@/lib/settings';
import Link from '@/components/AppLink';
import { requirePartner } from '@/lib/auth';
import { partnerOverview, insights, tierInfo, breakdown } from '@/lib/partner-data';
import { mergeSources } from '@/components/TrafficSources';
import { pct, epc } from '@/components/ui';
import { fmt } from '@/lib/money';
import { setGoal, markNotificationsRead, toggleLeaderboard } from '../actions';
import CountUp from '@/components/partner/CountUp';
import { asPartner } from '@/lib/db';
import { LiveClickCounter, LiveFeed } from '@/components/partner/LiveWidgets';
import { GoalTracker } from '@/components/partner/Interactive';
import AreaChart from '@/components/partner/AreaChart';
import SourceMix from '@/components/partner/SourceMix';
import { Header, Panel, Kpi, Live, Ring, EmptyState } from '@/components/partner/Kit';
import StartHere from '@/components/onboarding/StartHere';
import SoftLock from '@/components/onboarding/SoftLock';
import { welcomeState, creatorExperience, mediaAsset, CHAPTERS, TOUR_VIDEO } from '@/lib/welcome';
import { recordVideoProgress, markChapterDone, skipWelcome, dismissWelcome } from '../xp-actions';
import { IconArrow, IconBell, IconChart, IconCrown, IconEye, IconFlame, IconLink, IconSpark, IconWallet } from '@/components/partner/Icons';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Overview' };

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { partner } = await requirePartner();
  const [o, tips, src, welcome, cx] = await Promise.all([partnerOverview(partner.id), insights(partner.id), breakdown(partner.id, 'source', `now() - interval '30 days'`), welcomeState(partner.id), creatorExperience()]);
  const tourVideo = mediaAsset(TOUR_VIDEO);
  const sources = mergeSources(src.map((r: any) => ({ key: r.key, clicks: r.clicks, uniques: r.uniques, conversions: r.conversions, value: r.net })));
  const tier = await tierInfo(o.earn.lifetime);
  const daysLeft = Math.max(1, new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate() + 1);
  const goal = o.me.goal_monthly_cents ?? 0;
  const remaining = Math.max(0, goal - o.earn.month);
  // Early in the month there may be no posted conversions yet: fall back to the last 90 days for the daily plan.
  const base90 = await asPartner(partner.id, async (t) => (await t.query(`select
      (select count(*)::int from ledger where kind='commission' and not sync_adj and status <> 'reversed' and occurred_at > now() - interval '90 days') n,
      (select coalesce(sum(net_cents),0)::int from ledger where kind='commission' and status <> 'reversed' and occurred_at > now() - interval '90 days') net,
      (select count(*)::int from clicks where not is_bot and ts > now() - interval '90 days') clicks`))[0]);
  const avgConv = o.monthConv.n ? o.monthConv.net / o.monthConv.n : base90.n ? base90.net / base90.n : 0;
  const cvr = o.traffic.clicks && o.monthConv.n ? o.monthConv.n / o.traffic.clicks : base90.clicks ? base90.n / base90.clicks : 0.02;
  const convPerDay = avgConv ? remaining / avgConv / daysLeft : 0;
  const clicksPerDay = cvr ? convPerDay / cvr : 0;
  const milestones = [10000, 100000, 1000000];
  const hit = milestones.filter((m) => o.earn.lifetime >= m).pop();
  const nextDay = (await getSetting<string>('revenue_posting')) !== 'instant';
  const unread = o.notifications.filter((n: any) => !n.read_at).length;
  const firstName = String(o.me.display_name ?? '').split(' ')[0] || 'there';
  const pipeTotal = Math.max(1, o.earn.pending + Math.max(0, o.earn.approved) + o.earn.paid);
  const isNew = o.earn.lifetime === 0 && o.traffic.clicks === 0;
  // On the first days of a month the month total is often still $0; show the last 30 days instead of a big zero.
  const last30 = (o.daily as any[]).reduce((sum, d) => sum + Number(d.value || 0), 0);
  const heroLabel = o.earn.month > 0 || last30 === 0 ? 'Net earnings · this month' : 'Net earnings · last 30 days';
  const heroValue = o.earn.month > 0 || last30 === 0 ? o.earn.month : last30;
  const live = await asPartner(partner.id, async (t) => ({
    today: (await t.query(`select count(*)::int n from clicks where not is_bot and ts >= (date_trunc('day', now() at time zone report_tz()) at time zone report_tz())`))[0].n as number,
    recent: (await t.query(`select c.id, c.ts, coalesce(c.source, c.utm->>'source', 'direct') source, c.device, c.country, o.name offer, coalesce(lk.label, 'Main link') link
      from clicks c left join links lk on lk.id = c.link_id left join partner_offer_catalog() o on o.id = c.offer_id where not c.is_bot order by c.ts desc limit 8`)).map((r: any) => ({ ...r, ts: new Date(r.ts).toISOString() })),
  }));

  return (
    <>
      <Header eyebrow={greeting()} title={`Welcome back, ${firstName}.`} pop={isNew ? 'Let’s get your first click.' : undefined}
        sub="Every number here is your net share. That’s what lands in your account."
        right={<><Link href="/app/links" className="btn-ghost btn-sm"><IconLink size={15} />My links</Link><Link href="/app/offers" className="btn-primary btn-sm">Get a link <IconArrow size={15} /></Link></>} />

      {sp.welcome && <Moment tone="iris" title="Your links are live." body="Copy one from Links, put it in your bio, and post with a hook from the offer card. Always disclose." />}
      {hit && <Moment tone="ink" title={<>You passed <span className="num text-iris">{fmt(hit)}</span> in net earnings.</>} body="Milestones like this are where most partners start compounding. Keep the rhythm." />}
      {o.me.first_conversion_at && !hit && o.earn.lifetime > 0 && o.monthConv.n <= 1 && <Moment tone="aqua" title="First conversion. The hardest one is done." body="Now repeat what worked: same hook, same platform, this week." />}

      {welcome.show && (
        <div id="start-here" className="scroll-mt-24">
          <StartHere video={{ mp4: tourVideo.mp4, vtt: tourVideo.vtt, poster: tourVideo.poster }} chapters={CHAPTERS} coachingEnabled={cx.coaching_enabled}
            state={{ videoPct: welcome.videoPct, videoDone: welcome.videoDone, tourDone: welcome.tourDone, locked: welcome.locked, daysLeft: welcome.daysLeft, chapters: welcome.chapters, coachingBooked: welcome.coachingBooked }}
            actions={{ recordProgress: recordVideoProgress, markChapter: markChapterDone, skip: skipWelcome, dismiss: dismissWelcome }} />
        </div>
      )}

      <SoftLock locked={welcome.locked} skip={skipWelcome}>
      {/* Earnings hero */}
      <section data-tour="earnings" className="relative overflow-hidden rounded-[28px] bg-ink p-6 text-pearl shadow-[0_40px_90px_-40px_rgba(91,46,255,.55)] sm:p-9">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-uv/50 blur-[90px]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 left-10 h-72 w-72 rounded-full bg-iris/25 blur-[90px]" />
        <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[28px] ring-1 ring-inset ring-white/10" />
        <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-label text-pearl/55">{heroLabel}</span>
              <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] text-pearl/70">{tier.current.name}</span>
            </div>
            <div className="mt-3 text-[56px] font-semibold leading-[.95] tracking-[-0.05em] sm:text-[84px]"><CountUp value={heroValue} money /></div>
            <p className="mt-3 text-sm text-pearl/60">{nextDay ? 'Today’s earnings post tomorrow, matched to the network’s report.' : 'Updated as conversions sync.'}</p>
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              {[['Today', nextDay ? null : o.earn.today], ['This month', o.earn.month], ['Quarter', o.earn.quarter], ['Year', o.earn.year]].map(([l, v]) => (
                <div key={l as string}><dt className="text-[11px] uppercase tracking-label text-pearl/45">{l}</dt><dd className="num mt-1 text-lg font-semibold">{v == null ? <span className="text-[13px] font-medium text-pearl/50">Posts tomorrow</span> : fmt(v as number)}</dd></div>
              ))}
            </dl>
          </div>
          <div className="rounded-[20px] border border-white/10 bg-white/[.04] p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between"><span className="text-[11px] font-semibold uppercase tracking-label text-pearl/55">Payout pipeline</span><Link href="/app/payouts" className="text-xs text-iris hover:text-white">Details</Link></div>
            <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label="Pending, approved and paid earnings">
              <div className="h-full bg-peach" style={{ width: `${(o.earn.pending / pipeTotal) * 100}%` }} />
              <div className="h-full bg-iris" style={{ width: `${(Math.max(0, o.earn.approved) / pipeTotal) * 100}%` }} />
              <div className="h-full bg-aqua" style={{ width: `${(o.earn.paid / pipeTotal) * 100}%` }} />
            </div>
            <ul className="mt-4 space-y-2.5 text-sm">
              <Pipe dot="bg-peach" label="Pending" hint="Waiting on the advertiser" v={o.earn.pending} />
              <Pipe dot="bg-iris" label="Approved" hint="Paid on the next payout" v={Math.max(0, o.earn.approved)} />
              <Pipe dot="bg-aqua" label="Paid" hint="In your account" v={o.earn.paid} />
            </ul>
          </div>
        </div>
      </section>

      {/* KPIs */}
      <section className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="This month">
        <Kpi label="Clicks" value={<CountUp value={o.traffic.clicks} />} hint={<><span className="num">{o.traffic.uniques.toLocaleString()}</span> unique this month</>} icon={<IconEye size={16} />} />
        <Kpi label="Conversions" value={<CountUp value={o.monthConv.n} />} hint={`${pct(o.monthConv.n, o.traffic.clicks)} conversion rate`} icon={<IconSpark size={16} />} tone="aqua" />
        <Kpi label="Earnings per click" value={epc(o.monthConv.net, o.traffic.clicks)} hint="Net, this month" icon={<IconChart size={16} />} tone="peach" />
        <Kpi label="Streak" value={<>{o.streak}<span className="ml-1 text-base font-medium text-muted">day{o.streak === 1 ? '' : 's'}</span></>} hint={o.streak ? 'Keep it alive: one post today.' : 'Days in a row with clicks'} icon={<IconFlame size={16} />} tone="ink" />
      </section>

      {/* Chart + tier + goal */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.7fr_1fr]">
        <Panel title="Net earnings · last 30 days" aside={<Live>Live</Live>}>
          {o.daily.some((d: any) => Number(d.value) > 0)
            ? <AreaChart data={o.daily as any} money label="Net earnings per day, last 30 days" />
            : <EmptyState icon={<IconChart size={20} />} title="Your earnings chart starts with one conversion" body="Share a link today. Conversions appear here the moment they post." action={<Link href="/app/offers" className="btn-primary btn-sm">Pick an offer</Link>} />}
        </Panel>
        <div className="grid gap-4">
          <Panel title="Tier">
            <div className="flex items-center gap-5">
              <Ring value={tier.next ? o.earn.lifetime - tier.current.min_net_cents : 1} max={tier.next ? tier.next.min_net_cents - tier.current.min_net_cents : 1} size={104} stroke={9} label="Progress to next tier">
                <IconCrown size={22} className="text-uv" />
              </Ring>
              <div className="min-w-0">
                <div className="text-xl font-semibold tracking-tight">{tier.current.name}</div>
                <p className="mt-0.5 text-sm text-muted">{tier.current.perk}</p>
                {tier.next ? <p className="mt-2 text-sm"><b className="num">{fmt(tier.toNext)}</b> to <b>{tier.next.name}</b></p> : <p className="mt-2 text-sm">Top tier. Thank you.</p>}
              </div>
            </div>
            {tier.next && <p className="mt-4 rounded-[12px] bg-iris/25 px-3 py-2 text-[13px]">Unlocks: {tier.next.perk.toLowerCase()}.</p>}
          </Panel>
          <Panel title="Monthly goal" aside={goal ? <span className="num">{Math.min(100, Math.round((o.earn.month / goal) * 100))}%</span> : undefined}>
            <GoalTracker action={setGoal} goalCents={goal} earnedCents={o.earn.month} avgConvCents={avgConv} cvr={cvr} daysLeft={daysLeft} />
          </Panel>
        </div>
      </section>

      {/* Live clicks */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Panel title="Clicks today" aside={<Live>Updates every 10s</Live>}>
          <div className="text-[56px] font-semibold leading-none tracking-[-0.05em]"><LiveClickCounter initial={live.today} /></div>
          <p className="mt-3 text-sm text-muted">Real people tapping your links right now. Bots and link previews are filtered out.</p>
          <div className="mt-5 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-[12px] bg-line/[.04] p-3"><div className="label">This month</div><div className="num mt-1 text-lg font-semibold">{o.traffic.clicks.toLocaleString()}</div></div>
            <div className="rounded-[12px] bg-line/[.04] p-3"><div className="label">Unique</div><div className="num mt-1 text-lg font-semibold">{o.traffic.uniques.toLocaleString()}</div></div>
          </div>
        </Panel>
        <Panel title="Recent clicks" aside={<Link href="/app/stats" className="text-uv hover:underline">All stats</Link>}>
          <LiveFeed initial={live.recent} />
        </Panel>
      </section>

      {/* Sources + insights */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Where your clicks come from · 30 days" aside={<Link href="/app/stats" className="text-uv hover:underline">Full breakdown</Link>}>
          {sources.length ? <SourceMix rows={sources} /> : <EmptyState icon={<IconLink size={20} />} title="No clicks yet" body="Each platform you post on shows up here with its own numbers." />}
        </Panel>
        <Panel title="Make more money" className="bg-gradient-to-br from-card/70 to-iris/20">
          <ol className="space-y-3">
            {tips.map((t, i) => (
              <li key={t} className="flex gap-3 text-[15px] leading-snug">
                <span className="num mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-pearl">{i + 1}</span>{t}
              </li>
            ))}
          </ol>
        </Panel>
      </section>

      {/* Notifications + leaderboard */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Panel id="notifications" title={<span className="inline-flex items-center gap-2">Notifications {unread > 0 && <span className="rounded-full bg-uv px-2 py-0.5 text-[10px] font-semibold tracking-normal text-white">{unread} new</span>}</span>}
          aside={unread > 0 ? <form action={markNotificationsRead}><button className="text-xs font-medium text-uv">Mark all read</button></form> : undefined}>
          {o.notifications.length ? (
            <ul className="divide-y divide-line/[.06]">
              {o.notifications.map((n: any) => (
                <li key={n.id} className={`flex gap-3 py-3 first:pt-0 last:pb-0 ${n.read_at ? 'opacity-60' : ''}`}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? 'bg-line/20' : 'bg-uv'}`} />
                  <div className="min-w-0"><div className="text-sm font-medium">{n.title}</div><div className="text-xs text-muted">{n.body}</div><div className="mt-0.5 text-[11px] text-muted/80">{ago(n.created_at)}</div></div>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={<IconBell size={20} />} title="All quiet" body="Every conversion lands here the moment it posts." />}
        </Panel>
        <Panel title="Leaderboard · this month" aside={<form action={toggleLeaderboard}><button className="text-xs font-medium text-uv">{o.me.leaderboard_opt_in ? 'Hide me' : 'Show me'}</button></form>}>
          {o.leaderboard.length ? (<>
            <ol className="space-y-1.5">
              {o.leaderboard.map((r: any) => (
                <li key={r.rank + r.display_name} className={`flex items-center gap-3 rounded-[12px] px-3 py-2.5 ${r.is_me ? 'bg-iris/30 ring-1 ring-uv/20' : 'odd:bg-line/[.03]'}`}>
                  <span className={`num grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${Number(r.rank) <= 3 ? 'bg-ink text-pearl' : 'bg-line/10'}`}>{r.rank}</span>
                  <span className="flex min-w-0 flex-1 items-baseline gap-1 text-sm font-medium"><span className="truncate">{r.display_name}</span>{r.is_me && <span className="shrink-0 text-muted">(you{!o.me.leaderboard_opt_in && ' · hidden'})</span>}</span>
                  <span className="hidden text-xs text-muted sm:inline">{r.tier}</span>
                  <span className="num shrink-0 whitespace-nowrap text-right text-xs text-muted" title="Sales this month">{r.conversions} {Number(r.conversions) === 1 ? 'sale' : 'sales'}</span>
                  <span className="num min-w-[3.5rem] shrink-0 text-right text-sm font-semibold">{fmt(Number(r.net_cents))}</span>
                </li>
              ))}
            </ol>
            {!o.me.leaderboard_opt_in && <p className="mt-2 text-xs text-muted">You’re hidden. Only you can see your row.</p>}
          </>) : <EmptyState icon={<IconWallet size={20} />} title="The board is open" body="Opt in to show your display name and this month’s net. Others can’t see your details." />}
        </Panel>
      </section>

      {cx.coaching_enabled && !welcome.show && (
        <Link href="/app/coaching" className="group mt-4 flex items-center justify-between gap-4 rounded-[22px] bg-ink p-5 text-pearl transition hover:-translate-y-0.5 sm:p-6">
          <div><div className="text-[11px] font-semibold uppercase tracking-label text-pearl/55">1:1 coaching</div>
            <div className="mt-1 text-[18px] font-semibold tracking-[-0.02em]">{welcome.coachingBooked ? 'Your growth call is booked. Open it to prepare or reschedule.' : 'Book a 1:1 growth call. We’ll build your plan to 5X your revenue.'}</div></div>
          <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 transition group-hover:translate-x-0.5">→</span>
        </Link>
      )}
      </SoftLock>
    </>
  );
}

function Pipe({ dot, label, hint, v }: { dot: string; label: string; hint: string; v: number }) {
  return (
    <li className="flex items-center gap-3">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
      <span className="flex-1"><span className="font-medium">{label}</span> <span className="text-xs text-pearl/45">{hint}</span></span>
      <span className="num font-semibold">{fmt(v)}</span>
    </li>
  );
}

function Moment({ tone, title, body }: { tone: 'iris' | 'ink' | 'aqua'; title: React.ReactNode; body: string }) {
  const t = { iris: 'bg-gradient-to-r from-iris/50 to-peach/40 text-fg', ink: 'bg-ink text-pearl', aqua: 'bg-gradient-to-r from-aqua/70 to-iris/30 text-fg' }[tone];
  return (
    <div role="status" className={`relative mb-5 overflow-hidden rounded-[20px] p-5 motion-safe:animate-rise ${t}`}>
      <div className="flex items-start gap-3">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone === 'ink' ? 'bg-white/10' : 'bg-white/60'}`}><IconSpark size={18} /></span>
        <div><div className="text-[17px] font-semibold tracking-tight">{title}</div><p className={`mt-0.5 text-sm ${tone === 'ink' ? 'text-pearl/65' : 'text-fg/70'}`}>{body}</p></div>
      </div>
    </div>
  );
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Los_Angeles' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function ago(d: string | Date) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
