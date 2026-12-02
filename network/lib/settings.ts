import { q, one, type Q } from './db';
import { swrInvalidate } from './swr';
import { DEFAULT_SETTINGS } from './bootstrap';

export type Tier = { name: string; min_net_cents: number; perk: string };
export type Brand = { name: string; domain: string; link_host: string; support_email: string; pending_choice?: boolean };

export async function getSetting<T = any>(key: string, t?: Q): Promise<T> {
  const rows = t ? await t.query(`select value from settings where key=$1`, [key]) : await q(`select value from settings where key=$1`, [key]);
  return (rows[0]?.value ?? DEFAULT_SETTINGS[key]) as T;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  swrInvalidate(); // public pages cache settings-derived data (lib/swr.ts); show the change right away
  await q(`insert into settings(key,value,updated_at) values ($1,$2,now()) on conflict (key) do update set value=excluded.value, updated_at=now()`,
    [key, JSON.stringify(value)]);
}

export async function allSettings(): Promise<Record<string, any>> {
  const rows = await q(`select key, value from settings`);
  return Object.fromEntries([...Object.entries(DEFAULT_SETTINGS), ...rows.map((r) => [r.key, r.value])]);
}

export const brand = () => getSetting<Brand>('brand');

export function appUrl(): string {
  return (process.env.APP_URL ?? 'http://localhost:3100').replace(/\/$/, '');
}

/** Public base for tracking links. In production this is https://go.{brand}.com; locally it is APP_URL/go. */
export async function linkBase(): Promise<string> {
  if (process.env.LINK_BASE) return process.env.LINK_BASE.replace(/\/$/, '');
  return `${appUrl()}/go`;
}

export function tierFor(tiers: Tier[], lifetimeNetCents: number): { current: Tier; next: Tier | null; toNext: number } {
  const sorted = [...tiers].sort((a, b) => a.min_net_cents - b.min_net_cents);
  let current = sorted[0];
  for (const t of sorted) if (lifetimeNetCents >= t.min_net_cents) current = t;
  const next = sorted.find((t) => t.min_net_cents > lifetimeNetCents) ?? null;
  return { current, next, toNext: next ? next.min_net_cents - lifetimeNetCents : 0 };
}

/** The current monthly cohort window (America/New_York), used for the public urgency line. */
export function cohortWindow(now = new Date()): { month: string; closes: string; daysLeft: number } {
  const tz = 'America/New_York';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now).map((p) => [p.type, p.value]));
  const y = Number(parts.year), m = Number(parts.month), d = Number(parts.day);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const month = new Date(Date.UTC(y, m - 1, 15)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  return { month, closes: `${month.slice(0, 3)} ${last}`, daysLeft: last - d + 1 };
}

export async function cohortStatus(): Promise<{ cap: number; filled: number; weekCap: number; weekFilled: number }> {
  const cap = await getSetting<number>('cohort_cap');
  // Weekly onboarding batch: a quarter of the monthly spots, counting invites sent since Monday (New York time).
  const wk = await one<{ n: string }>(`select count(*) n from invites where revoked_at is null and created_at >= (date_trunc('week', now() at time zone 'America/New_York') at time zone 'America/New_York')`);
  const r = await one<{ n: string }>(`select count(*) n from partners where status in ('onboarding','active','paused') and not is_demo and not is_owner`);
  const pendingInvites = await one<{ n: string }>(`select count(*) n from invites where used_at is null and revoked_at is null and expires_at > now()`);
  return { cap, filled: Number(r?.n ?? 0) + Number(pendingInvites?.n ?? 0), weekCap: Math.max(1, Math.ceil(cap / 4)), weekFilled: Number(wk?.n ?? 0) };
}
