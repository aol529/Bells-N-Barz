-- 150: when each workout session started (2026-12-09).
-- The Workout tab's Session details has a "Started at" time: it fills in
-- with the time of the first ticked set and the member can change it. It is
-- saved with the session so My stats can count each session (two sessions
-- on one day count as two) and chart what time of day people train.
-- Local time of day as HH:MM text; empty for sessions logged before this.
-- Safe to run more than once.

alter table public.mls_history add column if not exists start_time text;

alter table public.mls_history drop constraint if exists mls_history_start_time_ok;
alter table public.mls_history add constraint mls_history_start_time_ok
  check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- Check: should list the new column.
select column_name, data_type from information_schema.columns
 where table_schema = 'public' and table_name = 'mls_history' and column_name = 'start_time';
