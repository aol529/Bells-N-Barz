-- ============================================================
-- 123: FINISHED SESSIONS — the weekly barbell counts finished workouts only
-- Run after 122-exercise-videos.sql. Safe to re-run.
--
-- A session's history row (mls_history) is saved as soon as one set is
-- ticked, so the Home barbell ("This week") used to fill a plate for a
-- single tick. Now a row counts only once the member presses
-- "Finish workout" (app or website), which stamps finished_at.
--
-- Rows from before this have no finished_at, so this week's barbell starts
-- again from empty (the reset). History, records and progress are untouched.
-- Members already update their own rows (policy "members manage own
-- mls_history"), so no new policy is needed.
-- ============================================================

alter table public.mls_history add column if not exists finished_at timestamptz;

create index if not exists mls_history_member_finished
  on public.mls_history (member_id, date_iso) where finished_at is not null;

-- Check:
--   select count(*) filter (where finished_at is not null) as finished, count(*) as all_rows from public.mls_history;
