-- Character health, part 3 of 3: History speaks the new rules.
-- Events never carry habit names. A task says which meter the habit raised, a "dirty" event
-- says which meter a drain took to 1 or 0, and both keep working with the existing paging.

alter table public.town_history add column detail text
  check (detail in ('clean', 'fed', 'bux', 'clean1', 'clean0', 'fed1', 'fed0'));

-- Old "became dirty" rows were the first bar of a clean stretch, which is the old stinky level.
-- Projected future boundaries no longer exist: drains write their own event when they happen.
delete from public.town_history where kind = 'dirty' and occurred_at > now();
update public.town_history set detail = 'clean1' where kind = 'dirty' and detail is null;

drop trigger pn_history_assignment on public.assignments;
drop trigger pn_history_profile on public.profiles;
drop function public.pn_history_assignment();
drop function public.pn_history_profile();
drop function public.pn_history_dirty(public.assignments, date);

-- Checks are permanent now, so only inserts matter. A task names the meter it raised and who
-- it raised it for (target_name stays empty when someone looks after themself).
drop trigger pn_history_log on public.habit_logs;
drop function public.pn_history_log();
drop index public.town_history_task_undo;
create function public.pn_history_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,target_name,detail,occurred_at)
  select p.group_id,'task',new.habit_id,new.day::text,p.display_name,p.look,
         case when new.improves is not null and a.ward_id <> p.id then w.display_name end,
         coalesce(new.improves, case when new.bux > 0 then 'bux' end),
         new.created_at
  from public.profiles p
  left join public.assignments a on a.group_id = p.group_id and a.caretaker_id = p.id
    and a.week_start = public.pn_week_start(new.day) and a.starts_on <= new.day
  left join public.profiles w on w.id = a.ward_id and w.group_id = p.group_id
  where p.id = new.user_id and p.group_id is not null;
  return null;
end $$;
create trigger pn_history_log after insert on public.habit_logs
  for each row execute function public.pn_history_log();

create or replace function public.pn_history(before_cursor text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cursor_time timestamptz := 'infinity';
  cursor_id uuid := 'ffffffff-ffff-ffff-ffff-ffffffffffff';
  cursor_data jsonb;
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  if before_cursor is not null then
    cursor_data := before_cursor::jsonb;
    cursor_time := (cursor_data->>0)::timestamptz;
    cursor_id := (cursor_data->>1)::uuid;
    if cursor_time is null or cursor_id is null then raise exception 'Invalid history cursor.'; end if;
  end if;
  return (
    with probe as materialized (
      select id,kind,actor_name,actor_look,target_name,detail,occurred_at,
        case when kind in ('task', 'undo') then (select h.user_id from public.habits h where h.id = source_id)
             else source_id end as actor_id
      from public.town_history
      where group_id = public.pn_my_group() and occurred_at <= now()
        and (occurred_at,id) < (cursor_time,cursor_id)
      order by occurred_at desc,id desc limit 11
    ), page as (
      select * from probe order by occurred_at desc,id desc limit 10
    )
    select jsonb_build_object(
      'events',coalesce(jsonb_agg(to_jsonb(page) order by occurred_at desc,id desc),'[]'::jsonb),
      'nextCursor',case when (select count(*) from probe) = 11 then
        (select jsonb_build_array(p.occurred_at,p.id)::text from page p order by p.occurred_at,p.id limit 1) end
    ) from page
  );
end $$;

-- pn_counts only served the old bar rules.
drop function public.pn_counts(uuid, date, date);
revoke execute on function public.pn_history_log() from public, anon, authenticated;
