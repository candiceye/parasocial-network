-- A habit you forgot to check can still be checked the next day, for the day before.
-- It earns 1 BUX like any check, within that day's 5 paid checks. Older days stay closed.
begin;

create function public.log_habit_on(habit uuid, on_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); balance int; pay int;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if on_day is null or on_day > t or on_day < t - 1 then raise exception 'Only today and yesterday can be checked off.'; end if;
  if on_day = t then return public.log_habit(habit, null::text); end if;
  perform id from public.profiles where id = uid for no key update;
  if not exists (select 1 from public.habits h where h.id = habit and h.user_id = uid and h.starts_on <= on_day and (h.ends_on is null or h.ends_on > on_day)) then
    raise exception 'That habit was not active that day.';
  end if;
  if exists (select 1 from public.habit_logs where habit_id = habit and day = on_day) then
    return jsonb_build_object('changed', false, 'ward', null);
  end if;
  balance := public.pn_total_dollars(uid);
  pay := case when (select count(*) from public.habit_logs where user_id = uid and day = on_day and bux > 0) >= 5 then 0 else 1 end;
  insert into public.habit_logs (habit_id, user_id, day, improves, bux) values (habit, uid, on_day, null, pay);
  return jsonb_build_object('changed', true, 'ward', null, 'improved', null, 'dollars_before', balance, 'dollars', balance + pay, 'capped', pay = 0);
end $$;
revoke execute on function public.log_habit_on(uuid, date) from public, anon;
grant execute on function public.log_habit_on(uuid, date) to authenticated;

commit;
