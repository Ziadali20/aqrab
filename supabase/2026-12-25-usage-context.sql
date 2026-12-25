-- Aqrab: more usage data (25 Dec 2026).
-- Already included in supabase/setup.sql. If you run setup.sql, you don't need
-- this file. It only adds the two columns, for a database set up before.
--
-- Adds two columns to aqrab_pings:
--   context  phone type, browser, installed or not, screen size, time zone,
--            language setting and load time.
--   log      TESTING ONLY: the full day-by-day prayer log (last 30 days).
--            Only `npm run dev` with window.AQRAB_TEST_FULL_LOG = true fills
--            it; the built app never does. Before real users: a consent screen.
-- Until this runs, the app keeps sending everything else and simply leaves
-- these out, so nothing breaks.
--
-- Safe to run more than once.

alter table public.aqrab_pings add column if not exists context jsonb;
alter table public.aqrab_pings add column if not exists log     jsonb;

-- The size cap, now with the new column (the public key can insert, so every
-- column stays capped against junk).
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

-- Check: both columns are there.
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'aqrab_pings' and column_name in ('context', 'log');
