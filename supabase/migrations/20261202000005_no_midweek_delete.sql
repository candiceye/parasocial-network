-- Habits can be added and renamed mid-week, but not deleted. Deleting waits for the Sunday plan.
begin;
drop function if exists public.remove_habit_today(uuid);
commit;
