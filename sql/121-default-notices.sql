-- ============================================================
-- 121: DEFAULT NOTICES — Monday reminders and Friday progress photos
-- Run after 120-first-week.sql. Safe to re-run (adds each one once).
--
-- Three weekly notices to every member, through the scheduler (sql/118),
-- so staff can change the words, times or switch them off in
-- Coach > Scheduled on the website or in the app:
--   Sunday 20:00  "Never skip a Monday" (the night before)
--   Monday 17:00  "Never skip a Monday" (before the evening session)
--   Friday 07:00  "Progress photo Friday": opens the progress photos
-- They start tomorrow, so none goes out the moment this is run.
-- Also lets a notice open the progress photos (link 'photos').
-- ============================================================

alter table public.scheduled_notices drop constraint if exists scheduled_notices_link_tab_check;
alter table public.scheduled_notices add constraint scheduled_notices_link_tab_check
  check (link_tab is null or link_tab in ('workout', 'schedule', 'inbox', 'accountability', 'billing', 'mealplan', 'wall', 'photos'));

insert into public.scheduled_notices (title, message, link_tab, who, repeat, send_time, weekdays, starts_on, created_by)
select v.title, v.message, v.link_tab, 'everyone', 'weekly', v.send_time::time, v.weekdays::smallint[],
       (now() at time zone 'Africa/Nairobi')::date + 1,
       (select u.id from public.users u where u.roles && array['admin']::text[] order by u.created_at limit 1)
from (values
  ('Never skip a Monday (Sunday night)',
   '{first}, tomorrow''s Monday. Never skip a Monday: tomorrow''s session sets the tone for your whole week. Pack your bag tonight 💪',
   'workout', '20:00', '{0}'),
  ('Never skip a Monday (Monday)',
   'It''s Monday, {first}. Never skip a Monday. Get today''s session in and the rest of the week follows 🔥',
   'workout', '17:00', '{1}'),
  ('Progress photo Friday',
   'Progress photo Friday 📸 {first}, take your front, side and back photos today, same spot and light as last time. Tap to open your photos.',
   'photos', '07:00', '{5}')
) as v(title, message, link_tab, send_time, weekdays)
where not exists (select 1 from public.scheduled_notices s where s.title = v.title);

-- ============================================================
-- Check:  select title, send_time, weekdays, starts_on, active from scheduled_notices order by created_at;
-- Undo:   delete from scheduled_notices where title in ('Never skip a Monday (Sunday night)',
--           'Never skip a Monday (Monday)', 'Progress photo Friday');
-- ============================================================
