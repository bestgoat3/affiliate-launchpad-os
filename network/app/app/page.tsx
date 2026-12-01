import { getSetting } from '@/lib/settings';
import Link from 'next/link';
import { requirePartner } from '@/lib/auth';
import { partnerOverview, insights, tierInfo, breakdown } from '@/lib/partner-data';
import TrafficSources, { mergeSources } from '@/components/TrafficSources';
import { Stat, Bars, Progress, PageHead, Pill, Empty, pct, epc } from '@/components/ui';
import { fmt } from '@/lib/money';
import { setGoal, markNotificationsRead, toggleLeaderboard } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Overview' };

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { partner } = await requirePartner();
  const [o, tips, src] = await Promise.all([partnerOverview(partner.id), insights(partner.id), breakdown(partner.id, 'source', `now() - interval '30 days'`)]);
  const sources = mergeSources(src.map((r: any) => ({ key: r.key, clicks: r.clicks, uniques: r.uniques, conversions: r.conversions, value: r.net })));
  const tier = await tierInfo(o.earn.lifetime);
  const daysLeft = Math.max(1, new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate() + 1);
  const goal = o.me.goal_monthly_cents ?? 0;
  const remaining = Math.max(0, goal - o.earn.month);
  const avgConv = o.monthConv.n ? o.monthConv.net / o.monthConv.n : 0;
  const cvr = o.traffic.clicks ? o.monthConv.n / o.traffic.clicks : 0.02;
  const convPerDay = avgConv ? remaining / avgConv / daysLeft : 0;
  const clicksPerDay = cvr ? convPerDay / cvr : 0;
  const milestones = [10000, 100000, 1000000];
  const hit = milestones.filter((m) => o.earn.lifetime >= m).pop();
  const nextDay = (await getSetting<string>('revenue_posting')) !== 'instant';
  const unread = o.notifications.filter((n: any) => !n.read_at).length;

  return (
    <>
      <PageHead title={`Hi, ${o.me.display_name}`} sub="Your numbers are net. That's what you keep." right={<Link href="/app/offers" className="btn-primary btn-sm">Get a link</Link>} />
      {sp.welcome && <div className="card mb-6 border-uv/30 bg-iris/20"><b>Your links are live.</b> Copy one from the Links tab, put it in your bio, and post with a hook from the offer card. Always disclose.</div>}
      {hit && <div className="card mb-6 flex items-center justify-between bg-ink text-pearl"><div><div className="label !text-pearl/60">Milestone</div><div className="mt-1 text-xl font-semibold">You passed <span className="num text-iris">{fmt(hit)}</span> in net earnings.</div></div></div>}
      {o.me.first_conversion_at && !hit && o.earn.lifetime > 0 && o.monthConv.n <= 1 && <div className="card mb-6 bg-aqua/40"><b>First conversion.</b> This is the hardest one. Now do it again.</div>}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Today" value={nextDay ? 'Posts tomorrow' : o.earn.today} money={!nextDay} hint={nextDay ? "Today's earnings post tomorrow, matched to the network's report" : undefined} />
        <Stat label="This week" value={o.earn.week} money />
        <Stat label="This month" value={o.earn.month} money />
        <Stat label="This quarter" value={o.earn.quarter} money />
        <Stat label="This year" value={o.earn.year} money />
      </section>
      <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pending" value={o.earn.pending} money hint="Waiting on advertiser approval" />
        <Stat label="Approved" value={o.earn.approved} money hint="Paid on the next payout" />
        <Stat label="Paid" value={o.earn.paid} money />
        <Stat label="Streak" value={`${o.streak} day${o.streak === 1 ? '' : 's'}`} hint="Days in a row with clicks" />
      </section>

      <section className="mt-6 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="card">
          <div className="flex items-center justify-between"><div className="label">Net earnings · last 30 days</div><span className="text-xs text-muted">Updated live as conversions sync</span></div>
          <div className="mt-4"><Bars data={o.daily as any} money /></div>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Mini label="Clicks (month)" v={o.traffic.clicks.toLocaleString()} />
            <Mini label="Unique clicks" v={o.traffic.uniques.toLocaleString()} />
            <Mini label="Conversion rate" v={pct(o.monthConv.n, o.traffic.clicks)} />
            <Mini label="EPC" v={epc(o.monthConv.net, o.traffic.clicks)} />
          </div>
        </div>
        <div className="space-y-4">
          <div className="card">
            <div className="label">Tier</div>
            <div className="mt-2 text-xl font-semibold">{tier.current.name}</div>
            <p className="mt-1 text-sm text-muted">{tier.current.perk}</p>
            {tier.next ? (<>
              <div className="mt-4"><Progress value={o.earn.lifetime - tier.current.min_net_cents} max={tier.next.min_net_cents - tier.current.min_net_cents} label="Progress to next tier" /></div>
              <p className="mt-2 text-sm"><b className="num">{fmt(tier.toNext)}</b> more net to reach <b>{tier.next.name}</b>: {tier.next.perk.toLowerCase()}.</p>
            </>) : <p className="mt-3 text-sm">Top tier. Thank you.</p>}
          </div>
          <div className="card">
            <div className="label">Monthly goal</div>
            {goal ? (<>
              <div className="mt-2 flex items-baseline justify-between"><span className="num text-xl font-semibold">{fmt(o.earn.month)}</span><span className="num text-sm text-muted">of {fmt(goal)}</span></div>
              <div className="mt-3"><Progress value={o.earn.month} max={goal} label="Goal progress" /></div>
              <p className="mt-3 text-sm text-muted">{remaining === 0 ? 'Goal hit. Raise it?' : avgConv ? <>To hit it: about <b className="num text-fg">{Math.ceil(clicksPerDay)}</b> clicks and <b className="num text-fg">{convPerDay.toFixed(1)}</b> conversions a day for {daysLeft} days.</> : 'Get your first conversion and we will show the daily clicks you need.'}</p>
            </>) : <p className="mt-2 text-sm text-muted">Set a goal and we&apos;ll show the clicks you need each day.</p>}
            <form action={setGoal} className="mt-3 flex gap-2"><input name="goal" className="input" inputMode="decimal" placeholder="$1,000" aria-label="Monthly goal in dollars" defaultValue={goal ? goal / 100 : ''} /><button className="btn-dark btn-sm">Set</button></form>
          </div>
        </div>
      </section>

      <section className="mt-6"><TrafficSources rows={sources} title="Traffic sources · last 30 days" /></section>

      <section className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="label">Make more money</div>
          <ul className="mt-3 space-y-3">{tips.map((t) => <li key={t} className="flex gap-3 text-[15px]"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-uv" />{t}</li>)}</ul>
        </div>
        <div className="card">
          <div className="flex items-center justify-between"><div className="label">Notifications {unread > 0 && <Pill tone="uv">{unread} new</Pill>}</div>
            {unread > 0 && <form action={markNotificationsRead}><button className="text-xs text-uv">Mark read</button></form>}</div>
          {o.notifications.length ? <ul className="mt-3 space-y-3">{o.notifications.map((n: any) => <li key={n.id} className={n.read_at ? 'opacity-60' : ''}><div className="text-sm font-medium">{n.title}</div><div className="text-xs text-muted">{n.body}</div></li>)}</ul>
            : <p className="mt-3 text-sm text-muted">Every conversion shows up here the moment it syncs.</p>}
        </div>
      </section>

      <section className="mt-6 card">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="label">Leaderboard · this month</div>
          <form action={toggleLeaderboard}><button className="btn-ghost btn-sm">{o.me.leaderboard_opt_in ? 'Hide me' : 'Show me on the leaderboard'}</button></form></div>
        {o.leaderboard.length ? (
          <table className="table mt-3"><thead><tr><th>#</th><th>Partner</th><th>Tier</th><th className="text-right">Conversions</th><th className="text-right">Net</th></tr></thead>
            <tbody>{o.leaderboard.map((r: any) => <tr key={r.rank + r.display_name} className={r.is_me ? 'bg-iris/20' : ''}><td className="num">{r.rank}</td><td>{r.display_name}{r.is_me && ' (you)'}</td><td>{r.tier}</td><td className="num text-right">{r.conversions}</td><td className="num text-right">{fmt(Number(r.net_cents))}</td></tr>)}</tbody></table>
        ) : <Empty title="No one on the board yet" body="Partners who opt in appear here with their display name." />}
      </section>
    </>
  );
}

function Mini({ label, v }: { label: string; v: string }) {
  return <div className="rounded-xl border border-line/10 bg-card/50 p-3"><div className="label">{label}</div><div className="num mt-1 text-lg font-semibold">{v}</div></div>;
}
