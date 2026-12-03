-- Honor system: a habit checked today can be deleted too. Its checks and BUX stay.
begin;

create or replace function public.remove_habit_today(habit uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); h public.habits;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  perform 1 from public.profiles where id = uid for update;
  select * into h from public.habits
    where id = habit and user_id = uid and starts_on <= t and (ends_on is null or ends_on > t);
  if h.id is null then raise exception 'Unknown habit.'; end if;
  if (select count(*) from public.habits where user_id = uid and starts_on <= t and (ends_on is null or ends_on > t)) <= 2 then
    raise exception 'You need at least 2 habits.';
  end if;
  -- Keep the row (and its logs) when it has any checks; otherwise it can go entirely.
  if h.starts_on = t and not exists (select 1 from public.habit_logs where habit_id = habit) then
    delete from public.habits where id = habit;
  else
    update public.habits set ends_on = t where id = habit;
  end if;
end $$;

commit;
