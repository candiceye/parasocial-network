-- Add a habit mid-week. It counts from today and carries into next week.
-- Changing or dropping habits still waits for the Sunday review.
begin;

create or replace function public.add_habit_today(habit_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); nm date; nme text; pos int; new_id uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  nme := left(btrim(coalesce(habit_name, '')), 40);
  if nme = '' then raise exception 'New habits need a name.'; end if;
  -- Serialize with other habit edits for this account.
  perform 1 from public.profiles where id = uid for update;
  nm := public.pn_week_start(t) + 7;
  if (select count(*) from public.habits where user_id = uid and starts_on <= t and (ends_on is null or ends_on > t)) >= 5 then
    raise exception 'You already have 5 habits.';
  end if;
  -- A Sunday plan for next week may already be full.
  if (select count(*) from public.habits where user_id = uid and starts_on <= nm and (ends_on is null or ends_on > nm)) >= 5 then
    raise exception 'Your plan for next week already has 5 habits.';
  end if;
  select coalesce(max(position), -1) + 1 into pos from public.habits
    where user_id = uid and starts_on <= t and (ends_on is null or ends_on > t);
  insert into public.habits (user_id, name, starts_on, position) values (uid, nme, t, pos) returning id into new_id;
  return new_id;
end $$;

revoke execute on function public.add_habit_today(text) from public, anon;
grant execute on function public.add_habit_today(text) to authenticated;

commit;
