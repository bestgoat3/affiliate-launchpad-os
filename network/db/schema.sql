-- Creator network schema. Money is always integer cents. Rates are basis points (3000 = 30%).
-- Partner-facing reads run as role app_partner with app.partner_id set; RLS + column grants enforce isolation.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_partner') then
    create role app_partner nologin;
  end if;
end $$;
-- Managed Postgres (Supabase, Neon, ...): the app role is not a superuser, so `set role app_partner` needs membership.
do $$ begin execute format('grant app_partner to %I', current_user); exception when others then null; end $$;

create table if not exists settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text,
  password_hash text,
  google_sub text unique,
  role text not null check (role in ('owner','admin','partner')),
  email_verified_at timestamptz,
  totp_secret text,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id text primary key,            -- sha256 of the cookie token
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists offers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  vertical text not null,
  payout_type text not null default 'CPA',
  gross_payout_cents integer not null check (gross_payout_cents >= 0),
  payout_is_estimate boolean not null default true,
  destination_url text not null,
  conversion_event text not null default '',
  key_points jsonb not null default '[]',
  hooks jsonb not null default '[]',
  rules text not null default '',
  best_traffic jsonb not null default '[]',
  banned_traffic jsonb not null default '[]',
  disclosure text not null default '',
  est_cvr numeric not null default 0.02,
  monthly_cap integer,
  network_campaign text,            -- AdsByMoney campaign name (matches the CSV "Campaign" column)
  epc_low_cents integer,            -- AdsByMoney "Est. EPC Range" (gross); partners see it net of their cut
  epc_high_cents integer,
  featured boolean not null default false,
  visible boolean not null default true,
  sort integer not null default 100,
  created_at timestamptz not null default now()
);

create table if not exists partners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references users(id) on delete set null,
  slug text not null unique,
  display_name text not null,
  email text not null,
  status text not null default 'onboarding' check (status in ('onboarding','active','paused','removed')),
  cut_bps integer not null default 3000 check (cut_bps between 0 and 10000),
  tier text not null default 'Associate',
  offer_access jsonb,               -- null = all visible offers, else array of offer ids
  leaderboard_opt_in boolean not null default false,
  onboarding jsonb not null default '{}',
  goal_monthly_cents integer,
  notes text not null default '',
  compliance_status text not null default 'ok',
  is_demo boolean not null default false,
  first_click_at timestamptz,
  first_conversion_at timestamptz,
  last_click_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists partner_offer_rates (
  partner_id uuid not null references partners(id) on delete cascade,
  offer_id uuid not null references offers(id) on delete cascade,
  cut_bps integer not null check (cut_bps between 0 and 10000),
  primary key (partner_id, offer_id)
);

create table if not exists links (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references partners(id) on delete cascade,
  offer_id uuid not null references offers(id) on delete cascade,
  label text not null default 'Main link',
  sub_slug text,                    -- null = the partner's default link for the offer
  code text not null unique,        -- short link code
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (partner_id, offer_id, sub_slug)
);
create unique index if not exists links_default_uniq on links(partner_id, offer_id) where sub_slug is null;

create table if not exists clicks (
  id uuid primary key,              -- click_id passed to the network as a sub-ID
  link_id uuid references links(id) on delete set null,
  partner_id uuid not null references partners(id) on delete cascade,
  offer_id uuid not null references offers(id) on delete cascade,
  ts timestamptz not null default now(),
  ip_hash text,
  user_agent text,
  device text, os text, browser text,
  country text, region text,
  referrer text,
  utm jsonb not null default '{}',
  is_unique boolean not null default true,
  is_bot boolean not null default false,
  is_demo boolean not null default false
);
create index if not exists clicks_partner_ts on clicks(partner_id, ts);
create index if not exists clicks_offer_ts on clicks(offer_id, ts);
create index if not exists clicks_iphash_ts on clicks(ip_hash, ts);

create table if not exists page_events (
  id bigserial primary key,
  partner_id uuid not null references partners(id) on delete cascade,
  offer_id uuid not null references offers(id) on delete cascade,
  kind text not null check (kind in ('view','cta')),
  ts timestamptz not null default now()
);

create table if not exists conversions (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('postback','api','csv','manual','demo')),
  dedupe_key text not null unique,  -- external transaction id, or click_id + event
  click_id uuid,
  partner_id uuid references partners(id) on delete set null,
  offer_id uuid references offers(id) on delete set null,
  status text not null check (status in ('pending','approved','reversed','paid')),
  gross_cents integer not null check (gross_cents >= 0),
  occurred_at timestamptz not null default now(),
  raw jsonb not null default '{}',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversions_partner on conversions(partner_id, occurred_at);

-- Unattributed conversions (no matching click) wait here for admin review.
create table if not exists ledger (
  id uuid primary key default gen_random_uuid(),
  conversion_id uuid not null references conversions(id) on delete cascade,
  partner_id uuid not null references partners(id) on delete cascade,
  offer_id uuid references offers(id) on delete set null,
  click_id uuid,                    -- copied from the conversion so partners can attribute earnings to their links
  kind text not null check (kind in ('commission','reversal','adjustment')),
  gross_cents integer not null,
  cut_bps integer not null,
  platform_cents integer not null,
  net_cents integer not null,
  status text not null check (status in ('pending','approved','reversed','paid')),
  payout_id uuid,
  occurred_at timestamptz not null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  check (platform_cents + net_cents = gross_cents)
);
create unique index if not exists ledger_one_per_kind on ledger(conversion_id, kind) where kind in ('commission','reversal');
create index if not exists ledger_partner on ledger(partner_id, occurred_at);
create index if not exists ledger_click on ledger(click_id);
-- AdsByMoney day-sync corrections ('net:abm-day:%' conversions) carry money only: they are never counted as conversions or announced.
alter table ledger add column if not exists sync_adj boolean not null default false;
update ledger l set sync_adj = true from conversions c where c.id = l.conversion_id and c.dedupe_key like 'net:abm-day:%' and not l.sync_adj;

create table if not exists payouts (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references partners(id) on delete cascade,
  amount_cents integer not null,
  status text not null default 'paid',
  reference text not null default '',
  paid_at timestamptz not null default now(),
  created_by uuid
);

create table if not exists applications (
  id uuid primary key default gen_random_uuid(),
  resume_token text not null unique,
  email text not null,
  name text not null default '',
  phone text not null default '',
  country text not null default '',
  state text not null default '',
  answers jsonb not null default '{}',
  score integer,
  score_reasons jsonb not null default '[]',
  flags jsonb not null default '[]',
  stage text not null default 'started' check (stage in
    ('started','applied','auto_scored','call_booked','call_done','approved','waitlisted','declined','info_requested','invited','account_setup','onboarded','active')),
  submitted_at timestamptz,
  call_at timestamptz,
  call_event_uri text,
  fast_track_code text,
  notes text not null default '',
  checklist jsonb not null default '{}',
  partner_id uuid references partners(id) on delete set null,
  nudges_sent jsonb not null default '[]',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists applications_email on applications(lower(email));

create table if not exists application_events (
  id bigserial primary key,
  application_id uuid not null references applications(id) on delete cascade,
  stage text not null,
  note text not null default '',
  actor text not null default 'system',
  at timestamptz not null default now()
);

create table if not exists invites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null default '',
  token_hash text not null unique,
  application_id uuid references applications(id) on delete set null,
  cut_bps integer not null default 3000,
  tier text not null default 'Associate',
  offer_access jsonb,
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  reminders_sent jsonb not null default '[]',
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists invite_codes (
  code text primary key,
  label text not null default '',
  uses integer not null default 0,
  max_uses integer not null default 25,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists email_templates (
  key text primary key,
  subject text not null,
  body text not null,
  updated_at timestamptz not null default now()
);

create table if not exists emails (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  template text not null,
  subject text not null,
  html text not null,
  status text not null default 'queued',
  provider_id text,
  error text,
  related_id text,
  created_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references partners(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists fraud_flags (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  partner_id uuid references partners(id) on delete cascade,
  click_id uuid,
  conversion_id uuid,
  detail text not null default '',
  status text not null default 'open' check (status in ('open','cleared','confirmed')),
  created_at timestamptz not null default now()
);

create table if not exists audit_log (
  id bigserial primary key,
  actor_id uuid,
  actor_email text,
  action text not null,
  target text not null default '',
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);

create table if not exists sync_runs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  status text not null default 'running',
  detail jsonb not null default '{}',
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists reconciliations (
  id uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end date not null,
  ours_conversions integer not null,
  theirs_conversions integer not null,
  ours_gross_cents integer not null,
  theirs_gross_cents integer not null,
  created_at timestamptz not null default now()
);

create table if not exists challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  metric text not null default 'conversions',
  target integer not null,
  starts_at date not null,
  ends_at date not null,
  created_at timestamptz not null default now()
);

-- ============ Revenue posting (next-day, matched to the network's daily report) ============
-- Revenue rows are stored the moment a postback arrives, but every revenue figure (partner and admin)
-- only counts rows whose event time is before posted_cutoff(): the start of today in the report timezone
-- ('next_day'), or infinity ('instant'). Clicks are always live.
create or replace function posted_cutoff() returns timestamptz
language sql stable security definer set search_path = public as $$
  select case
    when coalesce((select value #>> '{}' from settings where key = 'revenue_posting'), 'next_day') = 'instant' then 'infinity'::timestamptz
    else date_trunc('day', now() at time zone s.tz) at time zone s.tz
  end
  from (select coalesce((select value #>> '{}' from settings where key = 'report_timezone'), 'America/Los_Angeles') as tz) s
$$;
revoke all on function posted_cutoff() from public;

-- The report timezone (settings.report_timezone): every day / week / month boundary in admin and partner views uses it,
-- so a day's totals equal the network's daily report.
create or replace function report_tz() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select value #>> '{}' from settings where key = 'report_timezone'), 'America/Los_Angeles')
$$;
revoke all on function report_tz() from public;

-- Data repair: older imports could mark ledger rows 'paid' without a payout (network "paid" status). Only a payout pays.
update ledger set status = 'approved' where status = 'paid' and payout_id is null;

alter table ledger add column if not exists notified_at timestamptz;
alter table conversions drop constraint if exists conversions_gross_cents_check;
alter table reconciliations add column if not exists source text not null default 'manual';
alter table reconciliations add column if not exists matched boolean;
alter table reconciliations add column if not exists theirs_clicks integer;
alter table reconciliations add column if not exists detail jsonb not null default '{}';
create unique index if not exists recon_abm_day on reconciliations(period_start) where source = 'abm_day';

-- ============ Row-level security for partner-scoped reads ============
create or replace function app_partner_id() returns uuid language sql stable as $$
  select nullif(current_setting('app.partner_id', true), '')::uuid
$$;

alter table partners enable row level security;
alter table links enable row level security;
alter table clicks enable row level security;
alter table page_events enable row level security;
alter table ledger enable row level security;
alter table payouts enable row level security;
alter table notifications enable row level security;

drop policy if exists p_self on partners;
create policy p_self on partners for select to app_partner using (id = app_partner_id());
drop policy if exists p_links on links;
create policy p_links on links for all to app_partner using (partner_id = app_partner_id()) with check (partner_id = app_partner_id());
drop policy if exists p_clicks on clicks;
create policy p_clicks on clicks for select to app_partner using (partner_id = app_partner_id());
drop policy if exists p_events on page_events;
create policy p_events on page_events for select to app_partner using (partner_id = app_partner_id());
drop policy if exists p_ledger on ledger;
create policy p_ledger on ledger for select to app_partner using (partner_id = app_partner_id() and occurred_at < posted_cutoff());
drop policy if exists p_payouts on payouts;
create policy p_payouts on payouts for select to app_partner using (partner_id = app_partner_id());
drop policy if exists p_notifs on notifications;
create policy p_notifs on notifications for all to app_partner using (partner_id = app_partner_id()) with check (partner_id = app_partner_id());

-- Column grants: partners never get gross, cut, or platform amounts.
grant usage on schema public to app_partner;
grant select (id, slug, display_name, status, tier, leaderboard_opt_in, onboarding, goal_monthly_cents, first_click_at, first_conversion_at, created_at) on partners to app_partner;
grant select, insert, delete on links to app_partner;
grant select (id, link_id, partner_id, offer_id, ts, device, os, browser, country, region, referrer, utm, is_unique, is_bot) on clicks to app_partner;
grant select on page_events to app_partner;
grant select (id, conversion_id, partner_id, offer_id, click_id, kind, net_cents, status, payout_id, occurred_at, created_at, sync_adj) on ledger to app_partner;
grant select on payouts to app_partner;
grant select, update (read_at) on notifications to app_partner;
grant select on challenges to app_partner;

-- Offer catalog for the current partner: net payout only, already after that partner's cut.
drop function if exists partner_offer_catalog();
create function partner_offer_catalog()
returns table (id uuid, slug text, name text, vertical text, payout_type text, net_payout_cents integer,
  payout_is_estimate boolean, conversion_event text, key_points jsonb, hooks jsonb, rules text,
  best_traffic jsonb, banned_traffic jsonb, disclosure text, est_cvr numeric, featured boolean, sort integer,
  net_epc_low_cents integer, net_epc_high_cents integer)
language sql stable security definer set search_path = public as $$
  select o.id, o.slug, o.name, o.vertical, o.payout_type,
    (o.gross_payout_cents - round(o.gross_payout_cents * coalesce(r.cut_bps, p.cut_bps) / 10000.0))::integer,
    o.payout_is_estimate, o.conversion_event, o.key_points, o.hooks, o.rules, o.best_traffic, o.banned_traffic,
    o.disclosure, o.est_cvr, o.featured, o.sort,
    (o.epc_low_cents - round(o.epc_low_cents * coalesce(r.cut_bps, p.cut_bps) / 10000.0))::integer,
    (o.epc_high_cents - round(o.epc_high_cents * coalesce(r.cut_bps, p.cut_bps) / 10000.0))::integer
  from offers o
  join partners p on p.id = app_partner_id()
  left join partner_offer_rates r on r.partner_id = p.id and r.offer_id = o.id
  where o.visible and (p.offer_access is null or p.offer_access ? o.id::text)
  order by o.sort, o.name
$$;
revoke all on function partner_offer_catalog() from public;
grant execute on function partner_offer_catalog() to app_partner;

-- Opt-in leaderboard: display names and net totals for this month, no emails, no gross.
create or replace function partner_leaderboard()
returns table (rank bigint, display_name text, tier text, net_cents bigint, conversions bigint, is_me boolean)
language sql stable security definer set search_path = public as $$
  with t as (
    select p.id, p.display_name, p.tier,
      coalesce(sum(l.net_cents) filter (where l.status <> 'reversed'), 0) as net,
      count(*) filter (where l.kind = 'commission' and not l.sync_adj and l.status <> 'reversed') as conv
    from partners p
    left join ledger l on l.partner_id = p.id and l.occurred_at >= (date_trunc('month', now() at time zone report_tz()) at time zone report_tz()) and l.occurred_at < posted_cutoff()
      and (not l.is_demo or p.is_demo) -- the owner's outside income (is_demo rows on a real partner) never ranks
    where (p.leaderboard_opt_in or p.id = app_partner_id()) and p.status = 'active'
      and p.is_demo = (select is_demo from partners where id = app_partner_id())
    group by p.id
  )
  select rank() over (order by net desc), display_name, tier, net, conv, id = app_partner_id() from t order by net desc limit 25
$$;
revoke all on function partner_leaderboard() from public;
grant execute on function partner_leaderboard() to app_partner;

-- Admin two-factor: sessions start unverified for owner/admin until a TOTP code is entered.
alter table sessions add column if not exists mfa_ok boolean not null default true;
alter table users add column if not exists totp_pending text;

-- Traffic source per click / page event (tiktok, instagram, youtube, ... see lib/sources.ts).
alter table clicks add column if not exists source text;
alter table clicks add column if not exists referrer_host text;
alter table page_events add column if not exists source text;
update clicks set source = coalesce(nullif(utm->>'source',''), 'direct') where source is null;
create index if not exists clicks_partner_source on clicks(partner_id, source);
grant select (source, referrer_host) on clicks to app_partner;

-- Public social profiles shown on the creator profile page (/c/{slug}); see lib/socials.ts.
alter table partners add column if not exists socials jsonb not null default '[]';
alter table partners add column if not exists avatar_url text;
grant select (socials, avatar_url) on partners to app_partner;

-- Profile page views are not tied to one offer; `page` says which page produced the event.
alter table page_events alter column offer_id drop not null;
alter table page_events add column if not exists page text not null default 'bridge';
grant execute on function posted_cutoff() to app_partner;
grant execute on function report_tz() to app_partner;
-- Admin revenue reads go through this view so unposted revenue never leaks into totals.
drop view if exists posted_ledger;
create view posted_ledger as select * from ledger where occurred_at < posted_cutoff();

-- ============ Creator onboarding (admin invite -> guided profile -> account) ============
alter table partners add column if not exists socials jsonb not null default '[]';   -- [{platform, handle, url, followers, avg_views}]
alter table partners add column if not exists avatar_url text;
alter table partners add column if not exists profile jsonb not null default '{}';   -- legal name, phone, location, niche, audience, goals...
alter table invites add column if not exists profile jsonb not null default '{}';    -- onboarding answers saved as the creator types (autosave/resume)
alter table invites add column if not exists progress jsonb not null default '{}';   -- {step, step_name, opened_at}
alter table invites add column if not exists last_activity_at timestamptz;
alter table invites add column if not exists kind text not null default 'approval';  -- approval | admin
-- Profile photos: validated PNG/JPEG/WebP <= 2MB, served by /api/avatar/{partnerId}. Key: invite:{id} before the account exists, partner:{id} after.
create table if not exists avatars (
  key text primary key,
  mime text not null check (mime in ('image/png','image/jpeg','image/webp')),
  data bytea not null,
  sha text not null,
  updated_at timestamptz not null default now()
);
grant select (socials, avatar_url, profile) on partners to app_partner;

-- One row per scheduled job period (e.g. hourly:2026-12-01T07). Claimed under an advisory lock, so a job
-- runs at most once per period across replicas, restarts, and overlapping triggers (scheduler + /api/cron).
create table if not exists job_claims (
  kind text not null,
  period text not null,
  claimed_at timestamptz not null default now(),
  primary key (kind, period)
);

-- On-site booking (no Calendly): one row per scheduled call. A slot can hold only one live booking.
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references applications(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'booked' check (status in ('booked','cancelled','no_show','done')),
  ics_uid text not null unique,
  sequence integer not null default 0,
  attendee_tz text,
  note text not null default '',
  phone text not null default '',
  reminders_sent jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists bookings_one_per_slot on bookings(starts_at) where status = 'booked';
create unique index if not exists bookings_one_live_per_app on bookings(application_id) where status = 'booked';
alter table emails add column if not exists attachments jsonb not null default '[]';

-- ============ Offer catalog: the companies behind each AdsByMoney campaign ============
-- Payouts are GROSS (what the network pays the publisher). Partners only ever see net, via functions below.
create table if not exists offer_companies (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references offers(id) on delete cascade,
  company text not null,
  domain text not null default '',
  action text not null default '',
  gross_payout_cents integer check (gross_payout_cents is null or gross_payout_cents >= 0),
  revshare_pct numeric check (revshare_pct is null or (revshare_pct >= 0 and revshare_pct <= 100)),
  sort integer not null default 100,
  visible boolean not null default true,
  featured boolean not null default false,
  source text not null default 'sheet',      -- 'sheet' rows are refreshed from config/catalog.json until an admin edits them
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  unique (offer_id, company, action)
);
create index if not exists offer_companies_offer on offer_companies(offer_id, sort);
alter table offer_companies enable row level security;   -- no policy and no grant: app_partner can never read it
revoke all on offer_companies from app_partner;

-- Partner view of every company: net payout after that partner's cut (per-offer override aware).
-- Includes offers without a tracking link yet (has_link=false -> "Link coming soon").
drop function if exists partner_offer_companies();
create function partner_offer_companies()
returns table (offer_id uuid, offer_slug text, offer_name text, vertical text, has_link boolean,
  company text, domain text, action text, net_payout_cents integer, net_revshare_pct numeric, featured boolean, sort integer)
language sql stable security definer set search_path = public as $$
  select o.id, o.slug, o.name, o.vertical, (o.visible and o.destination_url <> ''),
    c.company, c.domain, c.action,
    case when c.gross_payout_cents is null then null
      else (c.gross_payout_cents - round(c.gross_payout_cents * coalesce(r.cut_bps, p.cut_bps) / 10000.0))::integer end,
    case when c.revshare_pct is null then null
      else round(c.revshare_pct * (10000 - coalesce(r.cut_bps, p.cut_bps)) / 10000.0, 2) end,
    c.featured, c.sort
  from offer_companies c
  join offers o on o.id = c.offer_id
  join partners p on p.id = app_partner_id()
  left join partner_offer_rates r on r.partner_id = p.id and r.offer_id = o.id
  where c.visible and (p.offer_access is null or p.offer_access ? o.id::text)
  order by o.sort, o.name, c.sort, c.company
$$;
revoke all on function partner_offer_companies() from public;
grant execute on function partner_offer_companies() to app_partner;

-- ============ Company logo cache (served same-origin from /api/logo/{domain}) ============
create table if not exists company_logos (
  domain text primary key,
  content bytea,
  content_type text,
  source text,                 -- apple-touch-icon | icon | google | duckduckgo | upload | none
  status text not null default 'pending',  -- pending | ok | failed
  fetched_at timestamptz,
  attempts integer not null default 0
);
alter table company_logos enable row level security;
revoke all on company_logos from app_partner;

-- ============ Offer availability on the network + creator access requests ============
alter table offers add column if not exists network_status text not null default 'live';
do $$ begin
  alter table offers add constraint offers_network_status_chk check (network_status in ('live','request'));
exception when duplicate_object then null; end $$;

create table if not exists offer_access_requests (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references partners(id) on delete cascade,
  offer_id uuid not null references offers(id) on delete cascade,
  company text,                -- optional: a specific company inside the offer
  status text not null default 'requested' check (status in ('requested','applied','approved','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  notified_at timestamptz
);
create unique index if not exists offer_access_requests_one on offer_access_requests(partner_id, offer_id, coalesce(company, ''));
alter table offer_access_requests enable row level security;
drop policy if exists p_access_req on offer_access_requests;
create policy p_access_req on offer_access_requests for select to app_partner using (partner_id = app_partner_id());
grant select (id, partner_id, offer_id, company, status, created_at) on offer_access_requests to app_partner;

-- Partner companies view now also reports network availability.
drop function if exists partner_offer_companies();
create function partner_offer_companies()
returns table (offer_id uuid, offer_slug text, offer_name text, vertical text, has_link boolean, network_status text, est_cvr numeric,
  company text, domain text, action text, net_payout_cents integer, net_revshare_pct numeric, featured boolean, sort integer)
language sql stable security definer set search_path = public as $$
  select o.id, o.slug, o.name, o.vertical, (o.visible and o.destination_url <> ''), o.network_status, o.est_cvr,
    c.company, c.domain, c.action,
    case when c.gross_payout_cents is null then null
      else (c.gross_payout_cents - round(c.gross_payout_cents * coalesce(r.cut_bps, p.cut_bps) / 10000.0))::integer end,
    case when c.revshare_pct is null then null
      else round(c.revshare_pct * (10000 - coalesce(r.cut_bps, p.cut_bps)) / 10000.0, 2) end,
    c.featured, c.sort
  from offer_companies c
  join offers o on o.id = c.offer_id
  join partners p on p.id = app_partner_id()
  left join partner_offer_rates r on r.partner_id = p.id and r.offer_id = o.id
  where c.visible and (p.offer_access is null or p.offer_access ? o.id::text)
  order by o.sort, o.name, c.sort, c.company
$$;
revoke all on function partner_offer_companies() from public;
grant execute on function partner_offer_companies() to app_partner;

-- ============ Direct-brand-link safety + retired offers ============
-- AdsByMoney comparison ("Top 10") pages can show the publisher's own name. Only destinations an admin
-- confirmed as direct brand links are used for partner traffic. link_safe: true/false = admin decision,
-- null = automatic (anything outside money.com is safe; money.com links need review).
alter table offers add column if not exists link_safe boolean;
alter table offers add column if not exists redirect_to_offer_id uuid references offers(id) on delete set null;
-- destination_mode: 'direct' = redirect to the destination (must be link_safe); 'comparison' = route through our
-- branded per-creator comparison page (see comparison mode), so the network's comparison page is never shown.
alter table offers add column if not exists destination_mode text not null default 'direct';
-- 'auto' = detect automatically (lib/comparison.ts: comparison when the Money.com /pr/ link lands on a comparison page).
-- Older dev databases may have the nullable variant (with a 2-value check constraint): widen the constraint FIRST,
-- then normalise to NOT NULL with 'auto' standing in for "automatic".
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'offers_destination_mode_check' and pg_get_constraintdef(oid) like '%auto%') then
    alter table offers drop constraint if exists offers_destination_mode_check;
    alter table offers add constraint offers_destination_mode_check check (destination_mode in ('direct','comparison','auto'));
  end if;
end $$;
update offers set destination_mode = 'auto' where destination_mode is null;
alter table offers alter column destination_mode set default 'direct';
alter table offers alter column destination_mode set not null;
create or replace function offer_link_safe(o offers) returns boolean language sql immutable as $$
  select coalesce(o.link_safe, o.destination_url !~* '(^|\.)money\.com(/|$)' and o.destination_url !~* '//([a-z0-9-]+\.)*money\.com')
$$;

-- ============ Branded comparison pages (lib/comparison.ts) ============
-- The resolved comparison-page URL contains the publisher's name: server-side only, never sent to a browser.
create table if not exists offer_lp_cache (
  offer_id uuid primary key references offers(id) on delete cascade,
  destination text not null,
  lp_url text,
  resolved_at timestamptz not null default now()
);
alter table offer_lp_cache enable row level security;   -- no policy, no grant: app_partner can never read it

-- A partner link is usable when the offer has a destination that is either a confirmed direct brand link or runs in
-- comparison mode. Comparison only works for a Money.com /pr/ link (lib/comparison.ts isMoneyPr): explicitly, unless its
-- last resolution says it does not land on a comparison page; or 'auto' with the last resolution (however old: /go
-- falls back to it when a re-resolve fails) being a comparison page. Returns only a boolean; security definer so callers
-- never need (and never get) read access to offer_lp_cache.
create or replace function offer_link_ready(o offers) returns boolean language sql stable security definer set search_path = public as $$
  select o.destination_url <> '' and (
    (o.destination_url ~* '^https?://secure[.]money[.]com/pr/' and (
      (o.destination_mode = 'comparison' and not exists (select 1 from offer_lp_cache c
          where c.offer_id = o.id and c.destination = o.destination_url and c.lp_url is null))
      or (o.destination_mode = 'auto' and exists (select 1 from offer_lp_cache c
          where c.offer_id = o.id and c.destination = o.destination_url and c.lp_url is not null))))
    or offer_link_safe(o))
$$;

drop function if exists partner_offer_catalog();
create function partner_offer_catalog()
returns table (id uuid, slug text, name text, vertical text, payout_type text, net_payout_cents integer,
  payout_is_estimate boolean, conversion_event text, key_points jsonb, hooks jsonb, rules text,
  best_traffic jsonb, banned_traffic jsonb, disclosure text, est_cvr numeric, featured boolean, sort integer,
  net_epc_low_cents integer, net_epc_high_cents integer, link_ready boolean)
language sql stable security definer set search_path = public as $$
  select o.id, o.slug, o.name, o.vertical, o.payout_type,
    (o.gross_payout_cents - round(o.gross_payout_cents * coalesce(r.cut_bps, p.cut_bps) / 10000.0))::integer,
    o.payout_is_estimate, o.conversion_event, o.key_points, o.hooks, o.rules, o.best_traffic, o.banned_traffic,
    o.disclosure, o.est_cvr, o.featured, o.sort,
    (o.epc_low_cents - round(o.epc_low_cents * coalesce(r.cut_bps, p.cut_bps) / 10000.0))::integer,
    (o.epc_high_cents - round(o.epc_high_cents * coalesce(r.cut_bps, p.cut_bps) / 10000.0))::integer,
    offer_link_ready(o)
  from offers o
  join partners p on p.id = app_partner_id()
  left join partner_offer_rates r on r.partner_id = p.id and r.offer_id = o.id
  where o.visible and (p.offer_access is null or p.offer_access ? o.id::text)
  order by o.sort, o.name
$$;
revoke all on function partner_offer_catalog() from public;
grant execute on function partner_offer_catalog() to app_partner;

drop function if exists partner_offer_companies();
create function partner_offer_companies()
returns table (offer_id uuid, offer_slug text, offer_name text, vertical text, has_link boolean, network_status text, est_cvr numeric,
  company text, domain text, action text, net_payout_cents integer, net_revshare_pct numeric, featured boolean, sort integer)
language sql stable security definer set search_path = public as $$
  select o.id, o.slug, o.name, o.vertical, (o.visible and offer_link_ready(o)), o.network_status, o.est_cvr,
    c.company, c.domain, c.action,
    case when c.gross_payout_cents is null then null
      else (c.gross_payout_cents - round(c.gross_payout_cents * coalesce(r.cut_bps, p.cut_bps) / 10000.0))::integer end,
    case when c.revshare_pct is null then null
      else round(c.revshare_pct * (10000 - coalesce(r.cut_bps, p.cut_bps)) / 10000.0, 2) end,
    c.featured, c.sort
  from offer_companies c
  join offers o on o.id = c.offer_id
  join partners p on p.id = app_partner_id()
  left join partner_offer_rates r on r.partner_id = p.id and r.offer_id = o.id
  where c.visible and o.redirect_to_offer_id is null and (p.offer_access is null or p.offer_access ? o.id::text)
  order by o.sort, o.name, c.sort, c.company
$$;
revoke all on function partner_offer_companies() from public;
grant execute on function partner_offer_companies() to app_partner;
alter table offers add column if not exists link_check jsonb;

-- Performance: admin-wide time windows and hot lookups (all idempotent).
create index if not exists clicks_ts on clicks(ts);
create index if not exists ledger_occurred on ledger(occurred_at);
create index if not exists ledger_payout_open on ledger(partner_id) where payout_id is null;
create index if not exists notifications_unread on notifications(partner_id) where read_at is null;
create index if not exists sessions_user on sessions(user_id);
create index if not exists emails_created on emails(created_at desc);
create index if not exists audit_log_at on audit_log(at desc);
create index if not exists fraud_flags_open on fraud_flags(status) where status = 'open';
create index if not exists page_events_partner_ts on page_events(partner_id, ts);

-- ============ Advertiser insights: shareable media kits + weekly network snapshots =====
create table if not exists media_kits (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,     -- sha256 of the share token; the token itself is shown once
  token_tail text not null,            -- last 6 chars, so the owner can tell links apart
  title text not null,
  range_key text not null,
  options jsonb not null default '{}',
  metrics jsonb not null,              -- frozen brand-safe snapshot (rounded, no PII, no money)
  views integer not null default 0,
  last_viewed_at timestamptz,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create table if not exists network_snapshots (
  week_start date primary key,         -- Monday, report timezone
  metrics jsonb not null,
  created_at timestamptz not null default now()
);
revoke all on media_kits from app_partner;
revoke all on network_snapshots from app_partner;

-- ============ Coaching calls (creator growth calls) ============
-- Coaching bookings share the bookings table (and its one-booking-per-slot index) with application calls,
-- so the owner can never be double-booked across both kinds.
alter table bookings alter column application_id drop not null;
alter table bookings add column if not exists kind text not null default 'application';
alter table bookings add column if not exists partner_id uuid references partners(id) on delete cascade;
alter table bookings add column if not exists questionnaire jsonb not null default '{}';
do $$ begin
  alter table bookings add constraint bookings_kind_check check (kind in ('application','coaching'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table bookings add constraint bookings_owner_check check ((kind = 'application' and application_id is not null) or (kind = 'coaching' and partner_id is not null));
exception when duplicate_object then null; end $$;
create unique index if not exists bookings_one_live_coaching on bookings(partner_id) where status = 'booked' and kind = 'coaching';
create index if not exists bookings_partner on bookings(partner_id) where partner_id is not null;
-- ============ Nightly backup + partner broadcasts (admin only; app_partner has no grants on these) ============
alter table emails add column if not exists text_body text;
create table if not exists backups (
  id uuid primary key default gen_random_uuid(),
  taken_at timestamptz not null default now(),
  data jsonb not null
);
create index if not exists backups_taken on backups(taken_at desc);
alter table backups enable row level security;
revoke all on backups from app_partner;

-- SMS consent: only partners who opted in can receive SMS broadcasts. Not granted to app_partner.
alter table partners add column if not exists sms_opt_in boolean not null default false;

create table if not exists broadcasts (
  id uuid primary key default gen_random_uuid(),
  channel text not null default 'email' check (channel in ('email','sms')),
  subject text not null default '',
  body text not null,
  segment jsonb not null default '{}',
  status text not null default 'draft' check (status in ('draft','queued','done','cancelled')),
  total integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  queued_at timestamptz,
  finished_at timestamptz
);
-- One row per recipient: the unique key makes a broadcast idempotent per partner (re-queueing never double-sends).
create table if not exists broadcast_recipients (
  id bigserial primary key,
  broadcast_id uuid not null references broadcasts(id) on delete cascade,
  partner_id uuid not null references partners(id) on delete cascade,
  to_addr text not null,
  status text not null default 'queued' check (status in ('queued','sending','sent','failed')),
  email_id uuid,
  error text,
  claimed_at timestamptz,
  sent_at timestamptz,
  unique (broadcast_id, partner_id)
);
create index if not exists broadcast_recipients_queue on broadcast_recipients(id) where status = 'queued';
create index if not exists broadcast_recipients_sent on broadcast_recipients(sent_at);
alter table broadcasts enable row level security;
alter table broadcast_recipients enable row level security;
revoke all on broadcasts from app_partner;
revoke all on broadcast_recipients from app_partner;

-- Backup + broadcast hardening.
-- Nightly backups carry their period (report-timezone date) so a retry reuses the stored snapshot instead of
-- storing (and pruning) another one; manual backups have no period and are retained separately.
alter table backups add column if not exists period text;
create unique index if not exists backups_period on backups(period) where period is not null;
-- Recipients whose partner became ineligible (removed, demo, SMS opt-out) after queueing are 'skipped', never sent.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'broadcast_recipients_status_check'
      and pg_get_constraintdef(oid) like '%skipped%') then
    alter table broadcast_recipients drop constraint if exists broadcast_recipients_status_check;
    alter table broadcast_recipients add constraint broadcast_recipients_status_check check (status in ('queued','sending','sent','failed','skipped'));
  end if;
end $$;
-- A claim without finished_at whose run died (deploy, OOM) can be taken over once it is stale. Claims that
-- existed before this column was added are treated as finished (the default fills them once, then is dropped).
alter table job_claims add column if not exists finished_at timestamptz default now();
alter table job_claims alter column finished_at drop default;

-- ============ AdsByMoney per-campaign daily metrics (admin only; app_partner has no grants) ============
-- One row per report-timezone day and AdsByMoney campaign, refreshed on every /api/sync/abm post (re-posting a
-- day replaces that day's rows). Only HOUSE rows are stored here (no known creator click in S1 and no creator
-- slug in S2): creator traffic is already counted by our own click tracking and ledger, so storing it again would
-- double count clicks. Revenue totals never read earnings_cents (house revenue already lives in conversions via
-- the day sync); it is used for per-offer breakdowns and to estimate conversions (AdsByMoney reports no count).
create table if not exists network_daily (
  day date not null,
  campaign text not null,
  offer_id uuid references offers(id) on delete set null,
  clicks integer not null default 0,
  earnings_cents bigint not null default 0,
  est_conversions integer not null default 0,
  source text not null default 'abm',
  updated_at timestamptz not null default now(),
  primary key (day, campaign)
);
create index if not exists network_daily_offer on network_daily(offer_id, day);
alter table network_daily enable row level security;
revoke all on network_daily from app_partner;

-- ============ Password resets (admin only; app_partner has no grants) ============
-- One row per reset link. Only the sha256 of the link token is stored; a link works once (used_at) and for
-- 60 minutes (expires_at). Creating a new link marks every earlier unused link for that user as used.
create table if not exists password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid references users(id) on delete set null,   -- the admin who made it; null when the user asked
  created_at timestamptz not null default now()
);
create index if not exists password_resets_user on password_resets(user_id) where used_at is null;
alter table password_resets enable row level security;
revoke all on password_resets from app_partner;

-- ============ Visitor glitches (admin only; app_partner has no grants) ============
-- Client-side errors reported by real visitors' browsers (components/GlitchReporter.tsx -> /api/client-error):
-- uncaught errors, unhandled rejections, React hydration errors, and pages with bad layout shift / slow LCP.
-- `notified` marks the row that sent the owner an ntfy alert; alerts are de-duplicated by (path, msg) per 30 minutes.
create table if not exists client_errors (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  path text not null,
  msg text not null,
  ua text not null default '',
  client_ts timestamptz,
  ip_hash text,
  notified boolean not null default false,
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists client_errors_recent on client_errors(created_at desc);
create index if not exists client_errors_dedupe on client_errors(path, msg, created_at desc) where notified;
alter table client_errors enable row level security;
revoke all on client_errors from app_partner;

-- The owner's own creator account (admin login, 0% cut); excluded from the public spots counter.
alter table partners add column if not exists is_owner boolean not null default false;
