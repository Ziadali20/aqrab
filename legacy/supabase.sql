-- Aqrab — R11 usage counting.
-- Run this once in your Supabase project: SQL Editor -> New query -> Run.

create table if not exists public.aqrab_pings (
  id          bigserial primary key,
  created_at  timestamptz not null default now(),
  device      text        not null,
  app_version text,
  language    text,
  gender      text,
  events      jsonb,
  daily       jsonb,
  weekly      jsonb
);

-- The app may insert. Nobody may read with the public key.
alter table public.aqrab_pings enable row level security;

drop policy if exists "app can insert pings" on public.aqrab_pings;
create policy "app can insert pings"
  on public.aqrab_pings for insert to anon
  with check (true);

-- No select policy on purpose: the anon key cannot read this table.
-- You read it in the Supabase dashboard, or with the service key on a server.

create index if not exists aqrab_pings_created_at_idx on public.aqrab_pings (created_at);
create index if not exists aqrab_pings_device_idx     on public.aqrab_pings (device);

-- Keep 90 days only, as the PRD says. Run it on a schedule, or by hand.
create or replace function public.aqrab_prune() returns void language sql as $$
  delete from public.aqrab_pings where created_at < now() - interval '90 days';
$$;

-- Two queries for the admin panel.

-- Devices and activity per day:
--   select (created_at at time zone 'UTC')::date as date,
--          count(distinct device) as active_devices,
--          count(*)              as pings
--   from public.aqrab_pings
--   group by 1 order by 1;

-- Gender split:
--   select coalesce(gender,'unknown') as segment, count(distinct device) as devices
--   from public.aqrab_pings group by 1;
