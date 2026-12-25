-- Aqrab: Supabase setup for usage counting (R11) and the admin panel.
-- Safe to run again: run the whole file after every update (last: 25 Dec 2026).
--
-- Run once: Supabase -> SQL Editor -> New query -> paste all of this -> Run.
-- Safe to run again after changes.
--
-- Who can do what:
--   the app (public key, role anon)        insert rows only, read nothing
--   any signed-in user (role authenticated) nothing, unless listed in aqrab_admins
--   an admin                               read the totals through aqrab_admin_summary


-- 1. The table the app writes to -------------------------------------------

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
-- Added 25 Dec 2026 (safe on an existing table):
--   context  phone type, browser, installed or not, screen size, time zone,
--            phone language, load time
--   log      TESTING ONLY: the full day-by-day prayer log, sent only from
--            `npm run dev` with AQRAB_TEST_FULL_LOG. The built app never sends it.
alter table public.aqrab_pings add column if not exists context jsonb;
alter table public.aqrab_pings add column if not exists log     jsonb;

-- The public key can insert, so cap the size of a row against junk.
alter table public.aqrab_pings drop constraint if exists aqrab_pings_size;
alter table public.aqrab_pings add constraint aqrab_pings_size check (
  length(device) <= 64
  and coalesce(length(app_version), 0) <= 32
  and coalesce(length(language), 0) <= 8
  and coalesce(length(gender), 0) <= 16
  and coalesce(pg_column_size(events), 0) < 200000
  and coalesce(pg_column_size(daily), 0) < 20000
  and coalesce(pg_column_size(weekly), 0) < 20000
  and coalesce(pg_column_size(context), 0) < 4000
  and coalesce(pg_column_size(log), 0) < 60000
);

create index if not exists aqrab_pings_created_at_idx on public.aqrab_pings (created_at);
create index if not exists aqrab_pings_device_idx     on public.aqrab_pings (device, created_at);

alter table public.aqrab_pings enable row level security;

drop policy if exists "app can insert pings" on public.aqrab_pings;
create policy "app can insert pings"
  on public.aqrab_pings for insert to anon
  with check (true);

grant insert on public.aqrab_pings to anon;
grant usage on sequence public.aqrab_pings_id_seq to anon;

-- Keep 90 days only, as the PRD says.
create or replace function public.aqrab_prune() returns void
language sql
set search_path = ''
as $$
  delete from public.aqrab_pings where created_at < now() - interval '90 days';
$$;
revoke all on function public.aqrab_prune() from public, anon, authenticated;

-- To prune every night, turn on pg_cron (Database -> Extensions), then run:
--   select cron.schedule('aqrab-prune', '15 3 * * *', 'select public.aqrab_prune()');


-- 2. Who is an admin ---------------------------------------------------------

create table if not exists public.aqrab_admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- No policies: only the Supabase dashboard can read or change this list.
alter table public.aqrab_admins enable row level security;
revoke all on public.aqrab_admins from anon, authenticated;

-- Runs as its owner so it can read aqrab_admins; it only answers yes or no.
create or replace function public.aqrab_is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.aqrab_admins where user_id = auth.uid());
$$;
revoke all on function public.aqrab_is_admin() from public, anon;
grant execute on function public.aqrab_is_admin() to authenticated;

drop policy if exists "admins can read pings" on public.aqrab_pings;
create policy "admins can read pings"
  on public.aqrab_pings for select to authenticated
  using (public.aqrab_is_admin());

grant select on public.aqrab_pings to authenticated;


-- 3. The totals the admin panel shows ---------------------------------------
--
-- Totals only. No single device's day-by-day log comes out of here.
-- Every value read from a row is checked first, so one junk row cannot
-- break the summary.

create or replace function public.aqrab_admin_summary(p_days int default 30, p_tz text default 'UTC')
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_days       int := greatest(1, least(coalesce(p_days, 30), 365));
  v_tz         text := case
                         when exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then p_tz
                         else 'UTC'
                       end;
  v_today      date := (now() at time zone v_tz)::date;
  v_since_date date := v_today - (v_days - 1);
  v_since      timestamptz := v_since_date::timestamp at time zone v_tz;
  v_since_txt  text := to_char(v_since_date, 'YYYY-MM-DD');
  result       jsonb;
begin
  if not public.aqrab_is_admin() then
    raise exception 'not an admin' using errcode = '42501';
  end if;

  with
  p as (
    select * from public.aqrab_pings where created_at >= v_since
  ),
  -- the newest row from each device in the range
  latest as (
    select distinct on (device) device, gender, language, app_version, weekly
    from p
    order by device, created_at desc
  ),
  firsts as (
    select device, min(created_at) as first_at
    from public.aqrab_pings
    group by device
  ),
  -- one row per device per day, from that device's newest report of the day
  drows as (
    select distinct on (p.device, r->>'date')
      r->>'date' as d,
      case when r->>'prayed'  ~ '^[0-9]{1,2}$' then (r->>'prayed')::int  else 0 end as prayed,
      case when r->>'missed'  ~ '^[0-9]{1,2}$' then (r->>'missed')::int  else 0 end as missed,
      case when r->>'excused' ~ '^[0-9]{1,2}$' then (r->>'excused')::int else 0 end as excused,
      case when r->>'active_devices' = '1' then 1 else 0 end as logged
    from p
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(p.daily) = 'array' then p.daily else '[]'::jsonb end
    ) as r
    where jsonb_typeof(r) = 'object'
      and r->>'date' ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    order by p.device, r->>'date', p.created_at desc
  ),
  ev as (
    select e->>'name' as name
    from p
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(p.events) = 'array' then p.events else '[]'::jsonb end
    ) as e
    where jsonb_typeof(e) = 'object'
      and length(e->>'name') between 1 and 40
      and e->>'at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
      and e->>'at' >= to_char(v_since at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS')
  ),
  rates as (
    select
      w->>'prayer' as prayer,
      avg(case when w->>'prayed_rate'  ~ '^[0-9]{1,3}$' then (w->>'prayed_rate')::int end)  as pr,
      avg(case when w->>'on_time_rate' ~ '^[0-9]{1,3}$' then (w->>'on_time_rate')::int end) as ot,
      count(*) as n
    from latest
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(latest.weekly) = 'array' then latest.weekly else '[]'::jsonb end
    ) as w
    where jsonb_typeof(w) = 'object'
      and w->>'prayer' in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')
    group by 1
  )
  select jsonb_build_object(
    'days',  v_days,
    'tz',    v_tz,
    'since', v_since_txt,
    'today', to_char(v_today, 'YYYY-MM-DD'),
    'devices_all_time', (select count(*) from firsts),
    'devices_in_range', (select count(*) from latest),
    'pings_in_range',   (select count(*) from p),
    'active_per_day', coalesce((
      select jsonb_agg(jsonb_build_object('date', d, 'value', n) order by d)
      from (
        select to_char((created_at at time zone v_tz)::date, 'YYYY-MM-DD') as d, count(distinct device) as n
        from p group by 1
      ) x
    ), '[]'::jsonb),
    'new_per_day', coalesce((
      select jsonb_agg(jsonb_build_object('date', d, 'value', n) order by d)
      from (
        select to_char((first_at at time zone v_tz)::date, 'YYYY-MM-DD') as d, count(*) as n
        from firsts where first_at >= v_since group by 1
      ) x
    ), '[]'::jsonb),
    'outcomes_per_day', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', d, 'prayed', sp, 'missed', sm, 'excused', se, 'devices', sl) order by d)
      from (
        select d, sum(prayed) as sp, sum(missed) as sm, sum(excused) as se, sum(logged) as sl
        -- a phone's local day can run one day ahead of v_tz, not more
        from drows where d >= v_since_txt and d <= to_char(v_today + 1, 'YYYY-MM-DD') group by d
      ) x
    ), '[]'::jsonb),
    'prayer_rates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'prayer', prayer, 'prayed_rate', round(pr), 'on_time_rate', round(ot), 'devices', n))
      from rates
    ), '[]'::jsonb),
    'gender', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by n desc, k)
      from (select coalesce(gender, 'unknown') as k, count(*) as n from latest group by 1) x
    ), '[]'::jsonb),
    'language', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by n desc, k)
      from (select coalesce(language, 'unknown') as k, count(*) as n from latest group by 1) x
    ), '[]'::jsonb),
    'versions', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by n desc, k)
      from (select coalesce(app_version, 'unknown') as k, count(*) as n from latest group by 1) x
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('key', name, 'value', n) order by n desc, name)
      from (select name, count(*) as n from ev group by 1) x
    ), '[]'::jsonb)
  )
  into result;

  return result;
end;
$$;

revoke all on function public.aqrab_admin_summary(int, text) from public, anon;
grant execute on function public.aqrab_admin_summary(int, text) to authenticated;


-- 3b. One row per device ------------------------------------------------------
--
-- Devices seen in the range, newest activity first. A device is a random id
-- made on the phone: there are no names or accounts. No day-by-day log here.

create or replace function public.aqrab_admin_devices(p_days int default 30, p_limit int default 200)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_days  int := greatest(1, least(coalesce(p_days, 30), 365));
  v_limit int := greatest(1, least(coalesce(p_limit, 200), 1000));
  v_since timestamptz := now() - make_interval(days => v_days);
  result  jsonb;
begin
  if not public.aqrab_is_admin() then
    raise exception 'not an admin' using errcode = '42501';
  end if;

  with
  p as (
    select * from public.aqrab_pings where created_at >= v_since
  ),
  latest as (
    select distinct on (device) device, gender, language, app_version
    from p
    order by device, created_at desc
  ),
  lctx as (
    select distinct on (device) device, context as c
    from p
    where jsonb_typeof(context) = 'object'
    order by device, created_at desc
  ),
  span as (
    select device, min(created_at) as first_at, max(created_at) as last_at, count(*) as reports
    from public.aqrab_pings
    where device in (select device from p)
    group by device
  ),
  ev as (
    select p.device, e->>'name' as name
    from p
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(p.events) = 'array' then p.events else '[]'::jsonb end
    ) as e
    where jsonb_typeof(e) = 'object'
      and e->>'at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
      and e->>'at' >= to_char(v_since at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS')
  ),
  counts as (
    select device,
           count(*) filter (where name = 'app_opened')    as opens,
           count(*) filter (where name = 'prayer_logged') as logs
    from ev group by device
  ),
  picked as (
    select l.device, s.first_at, s.last_at, s.reports, l.app_version, l.language, l.gender,
           coalesce(c.opens, 0) as opens, coalesce(c.logs, 0) as logs,
           left(x.c->>'platform', 16) as platform, left(x.c->>'browser', 16) as browser,
           case when x.c->>'installed' in ('true', 'false') then (x.c->>'installed')::boolean end as installed
    from latest l
    join span s using (device)
    left join counts c using (device)
    left join lctx x using (device)
    order by s.last_at desc
    limit v_limit
  )
  select jsonb_build_object(
    'total', (select count(*) from latest),
    'devices', coalesce(jsonb_agg(jsonb_build_object(
      'device', device,
      'first_seen', first_at,
      'last_seen', last_at,
      'reports', reports,
      'app_version', app_version,
      'language', language,
      'gender', gender,
      'opens', opens,
      'prayers_logged', logs,
      'platform', platform,
      'browser', browser,
      'installed', installed
    ) order by last_at desc), '[]'::jsonb)
  )
  into result
  from picked;

  return result;
end;
$$;

revoke all on function public.aqrab_admin_devices(int, int) from public, anon;
grant execute on function public.aqrab_admin_devices(int, int) to authenticated;


-- 3c. How the app is used (25 Dec 2026) ----------------------------------------
--
-- Feature use from the events, the device context, load time, errors, and the
-- TESTING-ONLY prayer log. Every value is checked before it is used.

create or replace function public.aqrab_admin_insights(p_days int default 30)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_days      int := greatest(1, least(coalesce(p_days, 30), 365));
  v_since     timestamptz := now() - make_interval(days => v_days);
  v_since_txt text := to_char(v_since at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS');
  result      jsonb;
begin
  if not public.aqrab_is_admin() then
    raise exception 'not an admin' using errcode = '42501';
  end if;

  with
  p as (
    select * from public.aqrab_pings where created_at >= v_since
  ),
  ev as (
    select p.device, e->>'name' as name, e->>'at' as at,
           case when jsonb_typeof(e->'props') = 'object' then e->'props' else '{}'::jsonb end as props
    from p
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(p.events) = 'array' then p.events else '[]'::jsonb end
    ) as e
    where jsonb_typeof(e) = 'object'
      and length(e->>'name') between 1 and 40
      and e->>'at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
      and e->>'at' >= v_since_txt
  ),
  -- each device's newest context
  ctx as (
    select distinct on (device) device, context as c
    from p
    where jsonb_typeof(context) = 'object'
    order by device, created_at desc
  ),
  -- TESTING ONLY: each device's newest full log, one row per day and prayer
  lg as (
    select distinct on (device) device, log
    from p
    where jsonb_typeof(log) = 'object'
    order by device, created_at desc
  ),
  cells as (
    select pr.key as prayer,
           case when pr.value->>'status' in ('masjid', 'jamaah', 'on_time', 'late', 'missed', 'excused')
                then pr.value->>'status' else 'not_logged' end as status,
           pr.value->>'sunnah' = 'true' as sunnah
    from lg
    cross join lateral jsonb_each(lg.log) as d
    cross join lateral jsonb_each(case when jsonb_typeof(d.value) = 'object' then d.value else '{}'::jsonb end) as pr
    where d.key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and pr.key in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')
      and jsonb_typeof(pr.value) = 'object'
  ),
  late as (
    select case
             when (props->>'days_back') !~ '^[0-9]{1,5}$' then null
             when (props->>'days_back')::int = 0 then 0
             when (props->>'days_back')::int = 1 then 1
             when (props->>'days_back')::int <= 6 then 2
             when (props->>'days_back')::int <= 29 then 3
             else 4 end as b
    from ev where name = 'prayer_logged'
  ),
  -- each device's time zone, only if Postgres knows it; else UTC
  dtz as (
    select device,
           case when c->>'timezone' in (select name from pg_catalog.pg_timezone_names)
                then c->>'timezone' else 'UTC' end as tz
    from ctx
  ),
  -- the hour of day each prayer was logged, in the phone's own time zone
  hours as (
    select extract(hour from ((ev.at)::timestamptz at time zone coalesce(dtz.tz, 'UTC')))::int as h
    from ev left join dtz using (device)
    where ev.name = 'prayer_logged'
      and ev.at ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:?[0-9]{2})?$'
  ),
  -- days each device was seen on, for "came back"
  seen as (
    select device, count(distinct (created_at at time zone 'UTC')::date) as n_days
    from p group by device
  ),
  -- TESTING ONLY: the log cells with their day and device
  dcells as (
    select lg.device, d.key as day, pr.key as prayer,
           case when pr.value->>'status' in ('masjid', 'jamaah', 'on_time', 'late', 'missed', 'excused')
                then pr.value->>'status' else 'not_logged' end as status,
           pr.value->>'sunnah' = 'true' as sunnah
    from lg
    cross join lateral jsonb_each(lg.log) as d
    cross join lateral jsonb_each(case when jsonb_typeof(d.value) = 'object' then d.value else '{}'::jsonb end) as pr
    where d.key ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      and pr.key in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')
      and jsonb_typeof(pr.value) = 'object'
  )
  select jsonb_build_object(
    'days', v_days,
    'devices_seen', (select count(*) from seen),
    'returning', (select count(*) from seen where n_days >= 2),
    'avg_days_seen', (select round(avg(n_days), 1) from seen),
    'per_device', jsonb_build_object(
      'opens', (select round(count(*)::numeric / nullif((select count(*) from seen), 0), 1) from ev where name = 'app_opened'),
      'logs',  (select round(count(*)::numeric / nullif((select count(*) from seen), 0), 1) from ev where name = 'prayer_logged')
    ),
    'log_hours', coalesce((
      select jsonb_agg(jsonb_build_object('key', h, 'value', n) order by h)
      from (select g.h, count(hours.h) as n
            from generate_series(0, 23) as g(h) left join hours on hours.h = g.h
            group by g.h) x
    ), '[]'::jsonb),
    'funnel', jsonb_build_object(
      'step1', (select count(distinct device) from ev where name = 'first_open_step' and props->>'step' = '1'),
      'step2', (select count(distinct device) from ev where name = 'first_open_step' and props->>'step' = '2'),
      'done',  (select count(distinct device) from ev where name = 'first_open_done')
    ),
    'screens', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by n desc, k)
      from (select left(coalesce(props->>'view', 'unknown'), 20) as k, count(*) as n
            from ev where name = 'screen_viewed' group by 1) x
    ), '[]'::jsonb),
    'logging', jsonb_build_object(
      'sheet_opened',   (select count(*) from ev where name = 'sheet_opened'),
      'closed_no_pick', (select count(*) from ev where name = 'sheet_closed_no_pick'),
      'prayer_logged',  (select count(*) from ev where name = 'prayer_logged'),
      'sunnah_toggled', (select count(*) from ev where name = 'sunnah_toggled'),
      'undo_status',    (select count(*) from ev where name = 'undo_used' and props->>'kind' = 'status'),
      'undo_sunnah',    (select count(*) from ev where name = 'undo_used' and props->>'kind' = 'sunnah')
    ),
    'how_late', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by b)
      from (select b, (array['Same day', '1 day later', '2–6 days later', '7–29 days later', '30+ days later'])[b + 1] as k,
                   count(*) as n
            from late where b is not null group by b) x
    ), '[]'::jsonb),
    'navigation', jsonb_build_object(
      'month_opened', (select count(*) from ev where name = 'month_view_opened'),
      'month_prev',   (select count(*) from ev where name = 'month_changed' and props->>'dir' = 'prev'),
      'month_next',   (select count(*) from ev where name = 'month_changed' and props->>'dir' = 'next'),
      'month_day',    (select count(*) from ev where name = 'month_day_picked'),
      'strip_day',    (select count(*) from ev where name = 'strip_day_picked'),
      'language',     (select count(*) from ev where name = 'language_changed'),
      'gender',       (select count(*) from ev where name = 'gender_changed')
    ),
    'context_devices', (select count(*) from ctx),
    'platform', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by n desc, k)
      from (select left(coalesce(c->>'platform', 'unknown'), 16) as k, count(*) as n from ctx group by 1) x
    ), '[]'::jsonb),
    'browser', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by n desc, k)
      from (select left(coalesce(c->>'browser', 'unknown'), 16) as k, count(*) as n from ctx group by 1) x
    ), '[]'::jsonb),
    'installed', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by n desc, k)
      from (select case c->>'installed' when 'true' then 'Home screen' when 'false' then 'Browser tab' else 'unknown' end as k,
                   count(*) as n from ctx group by 1) x
    ), '[]'::jsonb),
    'screen', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by o)
      from (select case
                     when c->>'screen_w' !~ '^[0-9]{1,5}$' then 'unknown'
                     when (c->>'screen_w')::int < 360 then 'Small phone (<360)'
                     when (c->>'screen_w')::int < 400 then 'Phone (360–399)'
                     when (c->>'screen_w')::int < 480 then 'Large phone (400–479)'
                     else 'Tablet or computer (480+)' end as k,
                   min(case when c->>'screen_w' ~ '^[0-9]{1,5}$' then (c->>'screen_w')::int else 99999 end) as o,
                   count(*) as n
            from ctx group by 1) x
    ), '[]'::jsonb),
    'timezone', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by n desc, k)
      from (select left(coalesce(nullif(c->>'timezone', ''), 'unknown'), 64) as k, count(*) as n
            from ctx group by 1 order by 2 desc, 1 limit 10) x
    ), '[]'::jsonb),
    'locale', coalesce((
      select jsonb_agg(jsonb_build_object('key', k, 'value', n) order by n desc, k)
      from (select left(coalesce(nullif(c->>'locale', ''), 'unknown'), 16) as k, count(*) as n
            from ctx group by 1 order by 2 desc, 1 limit 10) x
    ), '[]'::jsonb),
    'load_ms', (
      select jsonb_build_object(
        'median', round(percentile_cont(0.5) within group (order by ms)),
        'p90',    round(percentile_cont(0.9) within group (order by ms)),
        'n',      count(*))
      from (select (c->>'load_ms')::int as ms from ctx where c->>'load_ms' ~ '^[0-9]{1,6}$') x
    ),
    'errors', coalesce((
      select jsonb_agg(jsonb_build_object('message', m, 'source', src, 'count', n, 'devices', dv, 'last_at', la) order by n desc, la desc)
      from (select left(coalesce(props->>'message', '?'), 200) as m, left(coalesce(props->>'source', ''), 120) as src,
                   count(*) as n, count(distinct device) as dv, max(at) as la
            from ev where name = 'app_error' group by 1, 2 order by 3 desc, 5 desc limit 20) x
    ), '[]'::jsonb),
    'test_log', jsonb_build_object(
      'devices', (select count(*) from lg),
      'cells', coalesce((
        select jsonb_agg(jsonb_build_object('prayer', prayer, 'status', status, 'value', n) order by prayer, status)
        from (select prayer, status, count(*) as n from cells group by 1, 2) x
      ), '[]'::jsonb),
      'sunnah', coalesce((
        select jsonb_agg(jsonb_build_object('key', prayer, 'value', n) order by prayer)
        from (select prayer, count(*) filter (where sunnah) as n from cells group by 1) x
      ), '[]'::jsonb),
      -- per day, all test devices together: how many prayers had each status
      'per_day', coalesce((
        select jsonb_agg(jsonb_build_object('date', day, 'status', status, 'value', n) order by day, status)
        from (select day, status, count(*) as n from dcells group by 1, 2) x
      ), '[]'::jsonb),
      -- one row per test device: days in its log, prayers prayed / counted, Sunnah
      'by_device', coalesce((
        select jsonb_agg(jsonb_build_object(
          'device', device, 'days', nd, 'prayed', pr, 'counted', ct, 'sunnah', sn, 'last_day', ld) order by ld desc)
        from (select device,
                     count(distinct day) as nd,
                     count(*) filter (where status in ('masjid', 'jamaah', 'on_time', 'late')) as pr,
                     count(*) filter (where status <> 'excused') as ct,
                     count(*) filter (where sunnah) as sn,
                     max(day) as ld
              from dcells group by device) x
      ), '[]'::jsonb)
    )
  )
  into result;

  return result;
end;
$$;

revoke all on function public.aqrab_admin_insights(int) from public, anon;
grant execute on function public.aqrab_admin_insights(int) to authenticated;


-- 4. Make yourself an admin ------------------------------------------------
--
-- First create your login: Authentication -> Users -> Add user -> Create new
-- user (email + password, tick "Auto Confirm User"). Then put your email
-- below, remove the two dashes at the start of each line, and run just these lines:
--
-- insert into public.aqrab_admins (user_id)
--   select id from auth.users where email = 'YOUR-EMAIL@example.com'
--   on conflict do nothing;
--
-- Also turn off public sign-ups, so nobody else can create a login:
-- Authentication -> Sign In / Providers -> "Allow new users to sign up" -> off.
