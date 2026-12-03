-- Rename or remove a habit mid-week, effective immediately.
begin;

-- Renames in place, so past days show the new name too.
create or replace function public.rename_habit_today(habit uuid, new_name text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); nme text;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  nme := left(btrim(coalesce(new_name, '')), 40);
  if nme = '' then raise exception 'Habits need a name.'; end if;
  perform 1 from public.profiles where id = uid for update;
  update public.habits set name = nme
    where id = habit and user_id = uid and starts_on <= t and (ends_on is null or ends_on > t);
  if not found then raise exception 'Unknown habit.'; end if;
end $$;

-- Stops a habit from today on. A habit checked today must be unchecked first
-- (which takes back its BUX), so add, check, delete cannot farm BUX.
create or replace function public.remove_habit_today(habit uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); h public.habits;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  perform 1 from public.profiles where id = uid for update;
  select * into h from public.habits
    where id = habit and user_id = uid and starts_on <= t and (ends_on is null or ends_on > t);
  if h.id is null then raise exception 'Unknown habit.'; end if;
  if exists (select 1 from public.habit_logs where habit_id = habit and user_id = uid and day = t) then
    raise exception 'You checked this one today. Uncheck it first, then delete it.';
  end if;
  if (select count(*) from public.habits where user_id = uid and starts_on <= t and (ends_on is null or ends_on > t)) <= 2 then
    raise exception 'You need at least 2 habits.';
  end if;
  if h.starts_on = t then delete from public.habits where id = habit;
  else update public.habits set ends_on = t where id = habit;
  end if;
end $$;

revoke execute on function public.rename_habit_today(uuid, text), public.remove_habit_today(uuid) from public, anon;
grant execute on function public.rename_habit_today(uuid, text), public.remove_habit_today(uuid) to authenticated;

commit;
