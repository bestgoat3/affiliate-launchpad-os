import crypto from 'node:crypto';
import { q, one } from './db';
import { rangeFor, type Range } from './admin-data';
import { normalizeSource, SOURCE_LABELS } from './sources';

/**
 * Network analytics for pitching advertisers and running the network like an in-house program.
 * Everything here is aggregated. Two shapes:
 *  - NetworkInsights: full internal view for /admin/insights (includes money, creator names).
 *  - BrandSafeMetrics: rounded, PII-free, no gross/cut/margins — the only shape that leaves the admin
 *    (media kit pages, weekly report email, weekly API "brand_safe" field).
 */

// ---------- small helpers ----------
const n = (v: unknown) => Number(v ?? 0) || 0;

/** "35k" | "1.2M" | "10,000" | 3500 -> number (self-reported follower counts). */
export function parseCount(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
  const s = String(v ?? '').trim().toLowerCase().replace(/[,\s+]/g, '');
  const m = s.match(/^(\d+(?:\.\d+)?)([km])?$/);
  if (!m) return 0;
  const base = Number(m[1]) * (m[2] === 'k' ? 1_000 : m[2] === 'm' ? 1_000_000 : 1);
  return Math.round(base);
}

/** Rounded for outside eyes: exact under 100, nearest 10 under 1,000, then 2 significant figures. */
export function roundNice(x: number): number {
  const v = Math.round(Math.abs(x));
  const sign = x < 0 ? -1 : 1;
  if (v < 100) return sign * v;
  if (v < 1000) return sign * Math.round(v / 10) * 10;
  const mag = 10 ** (Math.floor(Math.log10(v)) - 1);
  return sign * Math.round(v / mag) * mag;
}
export const pct1 = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 1000) / 10 : 0);
export const growth = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : cur > 0 ? null : 0);
export function compact(x: number): string {
  if (x >= 1_000_000) return `${(x / 1_000_000).toFixed(x >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (x >= 1_000) return `${(x / 1_000).toFixed(x >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  return String(Math.round(x));
}
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

type Social = { platform?: string; handle?: string; followers?: unknown; avg_views?: unknown };
function socialsOf(p: { socials?: unknown; profile?: any }): Social[] {
  const s = Array.isArray(p.socials) ? (p.socials as Social[]) : [];
  return s.filter((x) => x && typeof x === 'object');
}
function primaryOf(p: { socials?: unknown; profile?: any }): { platform: string; followers: number } {
  const s = socialsOf(p);
  const pref = String(p.profile?.primary_platform ?? '').toLowerCase();
  const pick = s.find((x) => String(x.platform ?? '').toLowerCase() === pref) ?? [...s].sort((a, b) => parseCount(b.followers) - parseCount(a.followers))[0];
  return { platform: normalizeSource(String(pick?.platform ?? pref ?? 'other')), followers: parseCount(pick?.followers) };
}
const platformLabel = (k: string) => SOURCE_LABELS[normalizeSource(k)] ?? 'Other';

// ---------- full internal insights ----------
export interface NetworkInsights {
  range: { key: string; label: string };
  creators: { total: number; active: number; onboarding: number; paused: number; producing: number; byTier: { tier: string; n: number }[]; byPlatform: { platform: string; label: string; n: number }[] };
  reach: { followers: number; avgViews: number; creatorsReporting: number; byPlatform: { platform: string; label: string; followers: number }[] };
  totals: { clicks: number; uniques: number; views: number; conversions: number; gross: number; partnerNet: number; platform: number; house: number; cvr: number; epcGross: number };
  prev: { clicks: number; conversions: number; gross: number };
  growth: { clicks: number | null; conversions: number | null; gross: number | null };
  sources: { key: string; label: string; clicks: number; conversions: number; share: number; cvr: number }[];
  devices: { k: string; n: number; share: number }[];
  os: { k: string; n: number; share: number }[];
  geos: { k: string; n: number; share: number }[];
  verticals: { vertical: string; clicks: number; conversions: number; gross: number; cvr: number; epc: number }[];
  offers: { name: string; vertical: string; clicks: number; conversions: number; gross: number; cvr: number; epc: number }[];
  weekly: { week: string; clicks: number; conversions: number; gross: number; house: number }[];
  wow: { clicks: number | null; conversions: number | null; gross: number | null };
  mom: { clicks: number | null; conversions: number | null; gross: number | null };
  cohorts: { cohort: string; size: number; retention: number[] }[];
  topCreators: { id: string; name: string; anon: string; platform: string; followers: number; clicks: number; conversions: number; net: number }[];
  funnel: { views: number; clicks: number; conversions: number };
  firstConversion: { medianDays: number | null; n: number };
  hours: { hour: number; clicks: number }[];
  demand: { offer: string; requested: number; applied: number; approved: number }[];
  compliance: { creators: number; agreements: number; quizPassed: number; avgQuizAttempts: number | null; quizFirstTryRate: number };
}

export async function networkInsights(rangeKey = 'month', demo = false, from?: string, to?: string): Promise<NetworkInsights> {
  const r: Range = rangeFor(rangeKey, from, to);
  const W = (col: string) => `${col} >= ${r.from} and ${col} < ${r.to}`;
  const WP = (col: string) => `${col} >= ${r.prevFrom} and ${col} < ${r.prevTo}`;

  const [partners, tot, prevTot, house, prevHouse, src, dev, os, geo, vert, offs, weekly, cohortRows, top, viewRow, first, hours, demand] = await Promise.all([
    q(`select id, display_name, status, tier, socials, profile, onboarding, first_click_at, first_conversion_at, created_at from partners where is_demo=$1 and status <> 'removed'`, [demo]),
    one(`select
        (select count(*)::int from clicks where not is_bot and is_demo=$1 and ${W('ts')}) clicks,
        (select count(*)::int from clicks where not is_bot and is_unique and is_demo=$1 and ${W('ts')}) uniques,
        count(*) filter (where kind='commission' and not sync_adj and status <> 'reversed')::int conversions,
        coalesce(sum(gross_cents) filter (where status <> 'reversed'),0)::bigint gross,
        coalesce(sum(net_cents) filter (where status <> 'reversed'),0)::bigint partner_net,
        coalesce(sum(platform_cents) filter (where status <> 'reversed'),0)::bigint platform
      from posted_ledger where is_demo=$1 and ${W('occurred_at')}`, [demo]),
    one(`select
        (select count(*)::int from clicks where not is_bot and is_demo=$1 and ${WP('ts')}) clicks,
        count(*) filter (where kind='commission' and not sync_adj and status <> 'reversed')::int conversions,
        coalesce(sum(gross_cents) filter (where status <> 'reversed'),0)::bigint gross
      from posted_ledger where is_demo=$1 and ${WP('occurred_at')}`, [demo]),
    // House revenue: AdsByMoney revenue with no creator attached (the owner's own traffic), posted rule applied.
    one(`select coalesce(sum(gross_cents),0)::bigint v from conversions where partner_id is null and status <> 'reversed' and is_demo=$1
      and occurred_at < posted_cutoff() and ${W('occurred_at')}`, [demo]),
    one(`select coalesce(sum(gross_cents),0)::bigint v from conversions where partner_id is null and status <> 'reversed' and is_demo=$1
      and occurred_at < posted_cutoff() and ${WP('occurred_at')}`, [demo]),
    q(`select coalesce(c.source, c.utm->>'source','direct') k, count(c.id)::int clicks, count(l.id)::int conv
      from clicks c left join posted_ledger l on l.click_id=c.id and l.kind='commission' and not l.sync_adj and l.status <> 'reversed'
      where not c.is_bot and c.is_demo=$1 and ${W('c.ts')} group by 1`, [demo]),
    q(`select coalesce(device,'unknown') k, count(*)::int n from clicks where not is_bot and is_demo=$1 and ${W('ts')} group by 1 order by 2 desc`, [demo]),
    q(`select coalesce(os,'Other') k, count(*)::int n from clicks where not is_bot and is_demo=$1 and ${W('ts')} group by 1 order by 2 desc`, [demo]),
    q(`select coalesce(nullif(country,''),'??') k, count(*)::int n from clicks where not is_bot and is_demo=$1 and ${W('ts')} group by 1 order by 2 desc limit 12`, [demo]),
    q(`select o.vertical,
        (select count(*)::int from clicks c join offers oo on oo.id=c.offer_id where oo.vertical=o.vertical and not c.is_bot and c.is_demo=$1 and ${W('c.ts')}) clicks,
        (select count(*)::int from posted_ledger l join offers oo on oo.id=l.offer_id where oo.vertical=o.vertical and l.kind='commission' and not l.sync_adj and l.status <> 'reversed' and l.is_demo=$1 and ${W('l.occurred_at')}) conv,
        (select coalesce(sum(l.gross_cents),0)::bigint from posted_ledger l join offers oo on oo.id=l.offer_id where oo.vertical=o.vertical and l.status <> 'reversed' and l.is_demo=$1 and ${W('l.occurred_at')}) gross
      from (select distinct vertical from offers) o`, [demo]),
    q(`select o.name, o.vertical,
        (select count(*)::int from clicks c where c.offer_id=o.id and not c.is_bot and c.is_demo=$1 and ${W('c.ts')}) clicks,
        (select count(*)::int from posted_ledger l where l.offer_id=o.id and l.kind='commission' and not l.sync_adj and l.status <> 'reversed' and l.is_demo=$1 and ${W('l.occurred_at')}) conv,
        (select coalesce(sum(l.gross_cents),0)::bigint from posted_ledger l where l.offer_id=o.id and l.status <> 'reversed' and l.is_demo=$1 and ${W('l.occurred_at')}) gross
      from offers o`, [demo]),
    // Last 13 complete+current weeks (Monday start, report timezone).
    q(`with w as (select generate_series(date_trunc('week', now() at time zone report_tz())::date - 84, date_trunc('week', now() at time zone report_tz())::date, interval '7 day')::date wk)
      select to_char(w.wk,'YYYY-MM-DD') week,
        (select count(*)::int from clicks c where not c.is_bot and c.is_demo=$1 and (c.ts at time zone report_tz())::date >= w.wk and (c.ts at time zone report_tz())::date < w.wk + 7) clicks,
        (select count(*)::int from posted_ledger l where l.kind='commission' and not l.sync_adj and l.status <> 'reversed' and l.is_demo=$1 and (l.occurred_at at time zone report_tz())::date >= w.wk and (l.occurred_at at time zone report_tz())::date < w.wk + 7) conv,
        (select coalesce(sum(l.gross_cents),0)::bigint from posted_ledger l where l.status <> 'reversed' and l.is_demo=$1 and (l.occurred_at at time zone report_tz())::date >= w.wk and (l.occurred_at at time zone report_tz())::date < w.wk + 7) gross,
        (select coalesce(sum(x.gross_cents),0)::bigint from conversions x where x.partner_id is null and x.status <> 'reversed' and x.is_demo=$1 and x.occurred_at < posted_cutoff() and (x.occurred_at at time zone report_tz())::date >= w.wk and (x.occurred_at at time zone report_tz())::date < w.wk + 7) house
      from w order by w.wk`, [demo]),
    // Weekly activity per partner (weeks with >=1 human click) for cohort retention.
    q(`select p.id, to_char(date_trunc('week', p.created_at at time zone report_tz())::date,'YYYY-MM-DD') cohort,
        array_remove(array_agg(distinct to_char(date_trunc('week', c.ts at time zone report_tz())::date,'YYYY-MM-DD')), null) weeks
      from partners p left join clicks c on c.partner_id=p.id and not c.is_bot
      where p.is_demo=$1 and p.status <> 'removed' group by p.id, 2`, [demo]),
    q(`select p.id, p.display_name, p.socials, p.profile,
        (select count(*)::int from clicks c where c.partner_id=p.id and not c.is_bot and ${W('c.ts')}) clicks,
        (select count(*)::int from posted_ledger l where l.partner_id=p.id and l.kind='commission' and not l.sync_adj and l.status <> 'reversed' and ${W('l.occurred_at')}) conv,
        (select coalesce(sum(l.net_cents),0)::bigint from posted_ledger l where l.partner_id=p.id and l.status <> 'reversed' and ${W('l.occurred_at')}) net
      from partners p where p.is_demo=$1 and p.status <> 'removed'`, [demo]),
    one(`select count(*) filter (where kind='view')::int views from page_events e join partners p on p.id=e.partner_id where p.is_demo=$1 and ${W('e.ts')}`, [demo]),
    one(`select percentile_cont(0.5) within group (order by extract(epoch from (first_conversion_at - created_at))/86400.0) med, count(*)::int n
      from partners where is_demo=$1 and first_conversion_at is not null`, [demo]),
    q(`select extract(hour from ts at time zone report_tz())::int h, count(*)::int n from clicks where not is_bot and is_demo=$1 and ${W('ts')} group by 1`, [demo]),
    q(`select o.name offer, count(*) filter (where r.status='requested')::int requested, count(*) filter (where r.status='applied')::int applied,
        count(*) filter (where r.status='approved')::int approved
      from offer_access_requests r join offers o on o.id=r.offer_id join partners p on p.id=r.partner_id where p.is_demo=$1
      group by o.name order by count(*) desc limit 12`, [demo]),
  ]);

  // creators
  const ps = partners as any[];
  const byTier = new Map<string, number>(), byPlat = new Map<string, number>(), reachPlat = new Map<string, number>();
  let followers = 0, views = 0, reporting = 0;
  for (const p of ps) {
    byTier.set(p.tier ?? 'Associate', (byTier.get(p.tier ?? 'Associate') ?? 0) + 1);
    const prim = primaryOf(p);
    if (socialsOf(p).length) byPlat.set(prim.platform, (byPlat.get(prim.platform) ?? 0) + 1);
    let any = false;
    for (const s of socialsOf(p)) {
      const f = parseCount(s.followers), v = parseCount(s.avg_views);
      if (f > 0) { followers += f; any = true; const k = normalizeSource(String(s.platform ?? 'other')); reachPlat.set(k, (reachPlat.get(k) ?? 0) + f); }
      if (v > 0) views += v;
    }
    if (any) reporting++;
  }

  const t: any = tot ?? {}, pv: any = prevTot ?? {};
  const totals = {
    clicks: n(t.clicks), uniques: n(t.uniques), views: n((viewRow as any)?.views ?? 0), conversions: n(t.conversions),
    gross: n(t.gross), partnerNet: n(t.partner_net), platform: n(t.platform), house: n((house as any)?.v),
    cvr: pct1(n(t.conversions), n(t.clicks)), epcGross: n(t.clicks) ? Math.round(n(t.gross) / n(t.clicks)) : 0,
  };
  const prev = { clicks: n(pv.clicks), conversions: n(pv.conversions), gross: n(pv.gross) + n((prevHouse as any)?.v) };
  const allGross = totals.gross + totals.house;

  // sources (merged by normalized key)
  const srcMap = new Map<string, { clicks: number; conversions: number }>();
  for (const s of src as any[]) {
    const k = normalizeSource(s.k);
    const cur = srcMap.get(k) ?? { clicks: 0, conversions: 0 };
    cur.clicks += n(s.clicks); cur.conversions += n(s.conv); srcMap.set(k, cur);
  }
  const sources = [...srcMap.entries()].map(([key, v]) => ({ key, label: platformLabel(key), clicks: v.clicks, conversions: v.conversions, share: pct1(v.clicks, totals.clicks), cvr: pct1(v.conversions, v.clicks) }))
    .sort((a, b) => b.clicks - a.clicks);
  const mix = (rows: any[]) => { const tot2 = rows.reduce((s, x) => s + n(x.n), 0); return rows.map((x) => ({ k: String(x.k), n: n(x.n), share: pct1(n(x.n), tot2) })); };

  // weekly + growth
  const wk = (weekly as any[]).map((w) => ({ week: w.week, clicks: n(w.clicks), conversions: n(w.conv), gross: n(w.gross), house: n(w.house) }));
  const done = wk.slice(0, -1); // exclude the current partial week
  const last = done[done.length - 1], before = done[done.length - 2];
  const wow = last && before ? { clicks: growth(last.clicks, before.clicks), conversions: growth(last.conversions, before.conversions), gross: growth(last.gross + last.house, before.gross + before.house) } : { clicks: null, conversions: null, gross: null };
  const sum4 = (arr: typeof wk) => arr.reduce((s, w) => ({ clicks: s.clicks + w.clicks, conversions: s.conversions + w.conversions, gross: s.gross + w.gross + w.house }), { clicks: 0, conversions: 0, gross: 0 });
  const m1 = sum4(done.slice(-4)), m0 = sum4(done.slice(-8, -4));
  const mom = done.length >= 8 ? { clicks: growth(m1.clicks, m0.clicks), conversions: growth(m1.conversions, m0.conversions), gross: growth(m1.gross, m0.gross) } : { clicks: null, conversions: null, gross: null };

  // cohort retention: % of each signup-week cohort with clicks in week 0..7 after joining
  const cohortMap = new Map<string, { size: number; active: number[] }>();
  const nowWeek = wk[wk.length - 1]?.week;
  for (const c of cohortRows as any[]) {
    const e = cohortMap.get(c.cohort) ?? { size: 0, active: Array(8).fill(0) };
    e.size++;
    const base = Date.parse(c.cohort + 'T00:00:00Z');
    for (const w of (c.weeks ?? []) as string[]) {
      const i = Math.round((Date.parse(w + 'T00:00:00Z') - base) / (7 * 86400000));
      if (i >= 0 && i < 8) e.active[i]++;
    }
    cohortMap.set(c.cohort, e);
  }
  const cohorts = [...cohortMap.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-8).map(([cohort, e]) => {
    const elapsed = nowWeek ? Math.round((Date.parse(nowWeek + 'T00:00:00Z') - Date.parse(cohort + 'T00:00:00Z')) / (7 * 86400000)) : 0;
    return { cohort, size: e.size, retention: e.active.map((a, i) => (i <= elapsed ? pct1(a, e.size) : -1)) };
  });

  // top creators, anonymized labels assigned in rank order
  const ranked = (top as any[]).map((p) => ({ ...p, clicks: n(p.clicks), conv: n(p.conv), net: n(p.net) }))
    .filter((p) => p.clicks > 0 || p.conv > 0).sort((a, b) => b.net - a.net || b.conv - a.conv || b.clicks - a.clicks).slice(0, 10);
  const topCreators = ranked.map((p, i) => {
    const prim = primaryOf(p);
    const anon = `Creator ${LETTERS[i] ?? i + 1}`;
    return { id: p.id, name: p.display_name, anon, platform: platformLabel(prim.platform), followers: prim.followers, clicks: p.clicks, conversions: p.conv, net: p.net };
  });

  const hrs = new Map((hours as any[]).map((h) => [n(h.h), n(h.n)]));
  const quizAttempts = ps.map((p) => (Array.isArray(p.onboarding?.quiz_attempts) ? p.onboarding.quiz_attempts.length : 0)).filter((x) => x > 0);
  const quizPassed = ps.filter((p) => p.onboarding?.quiz?.passed_at).length;
  const firstTry = ps.filter((p) => p.onboarding?.quiz?.passed_at && Array.isArray(p.onboarding?.quiz_attempts) && p.onboarding.quiz_attempts.length === 1).length;

  return {
    range: { key: r.key, label: r.label },
    creators: {
      total: ps.length, active: ps.filter((p) => p.status === 'active').length, onboarding: ps.filter((p) => p.status === 'onboarding').length,
      paused: ps.filter((p) => p.status === 'paused').length, producing: ranked.length,
      byTier: [...byTier.entries()].map(([tier, k]) => ({ tier, n: k })).sort((a, b) => b.n - a.n),
      byPlatform: [...byPlat.entries()].map(([platform, k]) => ({ platform, label: platformLabel(platform), n: k })).sort((a, b) => b.n - a.n),
    },
    reach: { followers, avgViews: views, creatorsReporting: reporting, byPlatform: [...reachPlat.entries()].map(([platform, f]) => ({ platform, label: platformLabel(platform), followers: f })).sort((a, b) => b.followers - a.followers) },
    totals, prev,
    growth: { clicks: growth(totals.clicks, prev.clicks), conversions: growth(totals.conversions, prev.conversions), gross: growth(allGross, prev.gross) },
    sources, devices: mix(dev as any[]), os: mix(os as any[]), geos: mix(geo as any[]),
    verticals: (vert as any[]).map((v) => ({ vertical: v.vertical, clicks: n(v.clicks), conversions: n(v.conv), gross: n(v.gross), cvr: pct1(n(v.conv), n(v.clicks)), epc: n(v.clicks) ? Math.round(n(v.gross) / n(v.clicks)) : 0 }))
      .filter((v) => v.clicks || v.conversions).sort((a, b) => b.gross - a.gross || b.clicks - a.clicks),
    offers: (offs as any[]).map((o) => ({ name: o.name, vertical: o.vertical, clicks: n(o.clicks), conversions: n(o.conv), gross: n(o.gross), cvr: pct1(n(o.conv), n(o.clicks)), epc: n(o.clicks) ? Math.round(n(o.gross) / n(o.clicks)) : 0 }))
      .filter((o) => o.clicks || o.conversions).sort((a, b) => b.gross - a.gross || b.clicks - a.clicks).slice(0, 15),
    weekly: wk, wow, mom, cohorts, topCreators,
    funnel: { views: totals.views, clicks: totals.clicks, conversions: totals.conversions },
    firstConversion: { medianDays: (first as any)?.med == null ? null : Math.round(Number((first as any).med) * 10) / 10, n: n((first as any)?.n) },
    hours: Array.from({ length: 24 }, (_, h) => ({ hour: h, clicks: hrs.get(h) ?? 0 })),
    demand: (demand as any[]).map((d) => ({ offer: d.offer, requested: n(d.requested), applied: n(d.applied), approved: n(d.approved) })),
    compliance: {
      creators: ps.length, agreements: ps.filter((p) => p.onboarding?.agreement?.signed_at).length, quizPassed,
      avgQuizAttempts: quizAttempts.length ? Math.round((quizAttempts.reduce((a, b) => a + b, 0) / quizAttempts.length) * 10) / 10 : null,
      quizFirstTryRate: pct1(firstTry, quizPassed),
    },
  };
}

// ---------- brand-safe projection ----------
export interface BrandSafeMetrics {
  period: string;
  generated_at: string;
  creators: { active: number; producing: number; platforms: { label: string; share: number }[] };
  audience: { combined_followers: number; combined_avg_views: number; self_reported: true; by_platform: { label: string; followers: number }[] };
  performance: { clicks: number; unique_clicks: number; conversions: number; conversion_rate: number; landing_views: number };
  growth: { clicks_wow: number | null; conversions_wow: number | null; clicks_mom: number | null; conversions_mom: number | null };
  traffic_sources: { label: string; share: number; conversion_rate: number }[];
  devices: { label: string; share: number }[];
  top_geos: { label: string; share: number }[];
  verticals: { vertical: string; clicks: number; conversions: number; conversion_rate: number }[];
  weekly: { week: string; clicks: number; conversions: number }[];
  top_creators?: { label: string; platform: string; audience: string; clicks: number; conversions: number }[];
  compliance: { agreements_signed_pct: number; disclosure_quiz_pass_pct: number };
}

/** The ONLY projection that may leave the admin. No names, handles, ids, emails, money, cut or margins. Numbers rounded. */
export function brandSafe(i: NetworkInsights, opts: { topCreators?: boolean } = {}): BrandSafeMetrics {
  const platTotal = i.creators.byPlatform.reduce((s, p) => s + p.n, 0);
  const out: BrandSafeMetrics = {
    period: i.range.label,
    generated_at: new Date().toISOString(),
    creators: { active: roundNice(i.creators.active), producing: roundNice(i.creators.producing), platforms: i.creators.byPlatform.map((p) => ({ label: p.label, share: pct1(p.n, platTotal) })) },
    audience: { combined_followers: roundNice(i.reach.followers), combined_avg_views: roundNice(i.reach.avgViews), self_reported: true, by_platform: i.reach.byPlatform.slice(0, 6).map((p) => ({ label: p.label, followers: roundNice(p.followers) })) },
    performance: { clicks: roundNice(i.totals.clicks), unique_clicks: roundNice(i.totals.uniques), conversions: roundNice(i.totals.conversions), conversion_rate: i.totals.cvr, landing_views: roundNice(i.totals.views) },
    growth: { clicks_wow: i.wow.clicks, conversions_wow: i.wow.conversions, clicks_mom: i.mom.clicks, conversions_mom: i.mom.conversions },
    traffic_sources: i.sources.slice(0, 8).map((s) => ({ label: s.label, share: s.share, conversion_rate: s.cvr })),
    devices: i.devices.slice(0, 4).map((d) => ({ label: d.k, share: d.share })),
    top_geos: i.geos.filter((g) => g.k !== '??').slice(0, 5).map((g) => ({ label: g.k, share: g.share })),
    verticals: i.verticals.slice(0, 8).map((v) => ({ vertical: v.vertical, clicks: roundNice(v.clicks), conversions: roundNice(v.conversions), conversion_rate: v.cvr })),
    weekly: i.weekly.map((w) => ({ week: w.week, clicks: roundNice(w.clicks), conversions: roundNice(w.conversions) })),
    compliance: { agreements_signed_pct: pct1(i.compliance.agreements, i.compliance.creators), disclosure_quiz_pass_pct: pct1(i.compliance.quizPassed, i.compliance.creators) },
  };
  if (opts.topCreators) {
    out.top_creators = i.topCreators.slice(0, 5).map((c) => ({ label: c.anon, platform: c.platform, audience: c.followers ? compact(roundNice(c.followers)) : 'n/a', clicks: roundNice(c.clicks), conversions: roundNice(c.conversions) }));
  }
  return out;
}

// ---------- media kits ----------
export const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export async function createMediaKit(opts: { title: string; range: string; topCreators: boolean; days: number; createdBy?: string | null; demo?: boolean }): Promise<{ id: string; token: string }> {
  const ins = await networkInsights(opts.range, !!opts.demo);
  const metrics = brandSafe(ins, { topCreators: opts.topCreators });
  const token = crypto.randomBytes(24).toString('base64url');
  const row = await one<{ id: string }>(`insert into media_kits(token_hash, token_tail, title, range_key, options, metrics, expires_at, created_by)
    values ($1,$2,$3,$4,$5,$6, now() + make_interval(days => $7), $8) returning id`,
    [sha(token), token.slice(-6), opts.title.slice(0, 120) || 'Network report', ins.range.key, JSON.stringify({ topCreators: opts.topCreators }), JSON.stringify(metrics), Math.max(1, Math.min(365, opts.days)), opts.createdBy ?? null]);
  return { id: row!.id, token };
}

/** Resolve a public media kit token. Counts the view. Null when unknown, revoked or expired. */
export async function openMediaKit(token: string): Promise<{ title: string; metrics: BrandSafeMetrics; created_at: string; expires_at: string } | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const r = await one<any>(`update media_kits set views = views + 1, last_viewed_at = now()
    where token_hash=$1 and revoked_at is null and expires_at > now() returning title, metrics, created_at, expires_at`, [sha(token)]);
  return r ? { title: r.title, metrics: r.metrics, created_at: new Date(r.created_at).toISOString(), expires_at: new Date(r.expires_at).toISOString() } : null;
}

export const listMediaKits = () => q(`select id, title, token_tail, range_key, options, views, last_viewed_at, created_at, expires_at, revoked_at from media_kits order by created_at desc limit 50`);
export const revokeMediaKit = (id: string) => q(`update media_kits set revoked_at=now() where id=$1 and revoked_at is null`, [id]);

// ---------- weekly snapshots + report ----------
/** Monday (YYYY-MM-DD) of the week containing `d`, in the report timezone. */
export async function weekStartOf(offsetWeeks = 0): Promise<string> {
  const r = await one<{ wk: string }>(`select to_char(date_trunc('week', now() at time zone report_tz())::date + ($1::int * 7), 'YYYY-MM-DD') wk`, [offsetWeeks]);
  return r!.wk;
}

/** Snapshot one completed week (Mon..Sun). Idempotent: one row per week. Returns null when already stored. */
export async function snapshotWeek(weekStart: string, force = false): Promise<{ week_start: string; metrics: any } | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) throw new Error('bad week');
  if (!force && (await one(`select 1 from network_snapshots where week_start=$1::date`, [weekStart]))) return null;
  const end = new Date(Date.parse(weekStart + 'T00:00:00Z') + 6 * 86400000).toISOString().slice(0, 10);
  const ins = await networkInsights('custom', false, weekStart, end);
  const metrics = {
    week_start: weekStart, week_end: end,
    internal: { totals: ins.totals, creators: ins.creators, reach: ins.reach, verticals: ins.verticals, offers: ins.offers, sources: ins.sources },
    brand_safe: brandSafe(ins, { topCreators: true }),
  };
  await q(`insert into network_snapshots(week_start, metrics) values ($1::date, $2) on conflict (week_start) do update set metrics=excluded.metrics, created_at=now()`, [weekStart, JSON.stringify(metrics)]);
  return { week_start: weekStart, metrics };
}

export async function recentSnapshots(weeks = 12): Promise<{ week_start: string; metrics: any }[]> {
  const rows = await q(`select to_char(week_start,'YYYY-MM-DD') week_start, metrics from network_snapshots order by week_start desc limit $1`, [Math.max(1, Math.min(104, weeks))]);
  return rows.reverse() as any;
}

/** Plain-text weekly report (table + machine-readable JSON block) for the owner's inbox. */
export function weeklyReportText(cur: BrandSafeMetrics, prev: BrandSafeMetrics | null, weekStart: string): string {
  const d = (a: number, b: number | undefined) => (b == null ? 'n/a' : growth(a, b) == null ? 'new' : `${(growth(a, b) as number) >= 0 ? '+' : ''}${growth(a, b)}%`);
  const rows: [string, string, string][] = [
    ['Active creators', String(cur.creators.active), d(cur.creators.active, prev?.creators.active)],
    ['Producing creators', String(cur.creators.producing), d(cur.creators.producing, prev?.creators.producing)],
    ['Combined audience (self-reported)', compact(cur.audience.combined_followers), d(cur.audience.combined_followers, prev?.audience.combined_followers)],
    ['Clicks', cur.performance.clicks.toLocaleString('en-US'), d(cur.performance.clicks, prev?.performance.clicks)],
    ['Unique clicks', cur.performance.unique_clicks.toLocaleString('en-US'), d(cur.performance.unique_clicks, prev?.performance.unique_clicks)],
    ['Conversions', cur.performance.conversions.toLocaleString('en-US'), d(cur.performance.conversions, prev?.performance.conversions)],
    ['Conversion rate', `${cur.performance.conversion_rate}%`, prev ? `${Math.round((cur.performance.conversion_rate - prev.performance.conversion_rate) * 10) / 10} pts` : 'n/a'],
  ];
  const table = rows.map(([a, b, c]) => `${a}: ${b} (WoW ${c})`).join('\n');
  const verts = cur.verticals.slice(0, 5).map((v) => `${v.vertical}: ${v.clicks} clicks, ${v.conversions} conversions (${v.conversion_rate}%)`).join('\n') || 'No vertical activity yet.';
  const srcs = cur.traffic_sources.slice(0, 5).map((s) => `${s.label} ${s.share}%`).join(', ') || 'No traffic yet.';
  const json = JSON.stringify({ week_start: weekStart, current: cur, previous: prev }, null, 0);
  return `Week of ${weekStart}. Brand-safe numbers (rounded, no creator names, no money).\n\n${table}\n\nTop verticals:\n${verts}\n\nTraffic sources: ${srcs}\n\n---METRICS-JSON---\n${json}\n---END---`;
}

/**
 * Monday job: from 06:00 report-tz on Mondays, snapshot last week (once) and email the owners the weekly report.
 * Idempotent through the snapshot row + a settings marker for the email.
 */
export async function weeklySnapshotJob(now = new Date()): Promise<number> {
  const t = await one<{ dow: number; hr: number }>(`select extract(isodow from $1::timestamptz at time zone report_tz())::int dow, extract(hour from $1::timestamptz at time zone report_tz())::int hr`, [now.toISOString()]);
  if (!t || t.dow !== 1 || t.hr < 6) return 0;
  const lastWeek = await one<{ wk: string }>(`select to_char(date_trunc('week', $1::timestamptz at time zone report_tz())::date - 7, 'YYYY-MM-DD') wk`, [now.toISOString()]);
  const wk = lastWeek!.wk;
  await snapshotWeek(wk);
  const sent = await one(`select 1 from settings where key='weekly_report_sent' and value = to_jsonb($1::text)`, [wk]);
  if (sent) return 0;
  await sendWeeklyReport(wk);
  await q(`insert into settings(key,value) values ('weekly_report_sent', to_jsonb($1::text)) on conflict (key) do update set value=excluded.value, updated_at=now()`, [wk]);
  return 1;
}

export async function sendWeeklyReport(weekStart: string): Promise<number> {
  const cur = await one<{ metrics: any }>(`select metrics from network_snapshots where week_start=$1::date`, [weekStart]);
  if (!cur) return 0;
  const prev = await one<{ metrics: any }>(`select metrics from network_snapshots where week_start=$1::date - 7`, [weekStart]);
  const report = weeklyReportText(cur.metrics.brand_safe, prev?.metrics?.brand_safe ?? null, weekStart);
  const { sendEmail } = await import('./email');
  const { appUrl } = await import('./settings');
  const owners = await q<{ email: string }>(`select email from users where role in ('owner','admin')`);
  for (const o of owners) await sendEmail('weekly_network_report', o.email, { week: weekStart, report, insights_url: `${appUrl()}/admin/insights` }, `weekly:${weekStart}`).catch(() => undefined);
  return owners.length;
}

// ---------- CSV ----------
const csvCell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // spreadsheet formula injection guard
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Flatten a metrics object to section,metric,value rows. */
export function metricsCsv(obj: unknown): string {
  const rows: string[][] = [['section', 'metric', 'value']];
  const walk = (prefix: string, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) { for (const [k, x] of Object.entries(v)) walk(prefix ? `${prefix}.${k}` : k, x); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(`${prefix}[${i}]`, x)); return; }
    const dot = prefix.indexOf('.');
    rows.push([dot > 0 ? prefix.slice(0, dot) : prefix, dot > 0 ? prefix.slice(dot + 1) : '', String(v ?? '')]);
  };
  walk('', obj);
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}
