-- No user or habit foreign keys: a resident can leave or delete their account.
create table public.town_history (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  kind text not null check (kind in ('task', 'dirty', 'tomato')),
  source_id uuid not null, -- habit, ward, or thrower
  source_key text not null, -- game day or idempotent throw request
  actor_name text not null,
  actor_look jsonb,
  target_name text,
  occurred_at timestamptz not null,
  unique (group_id, kind, source_id, source_key)
);
create index town_history_page on public.town_history(group_id, occurred_at desc, id desc);
alter table public.town_history enable row level security;
revoke all on public.town_history from public, anon, authenticated;

-- Each assignment has at most six non-Monday boundaries. Materialize the
-- first bar of each clean stretch, assuming no more logs. A check or undo
-- recalculates its still-future boundaries in the same transaction. Reads
-- only expose elapsed boundaries, even if cron or push delivery is offline.
create function public.pn_history_dirty(a public.assignments, first_boundary date)
returns void language plpgsql security definer set search_path = '' as $$
declare
  counts int[];
  bars int := 0;
  boundary date;
  k int;
begin
  delete from public.town_history h where h.group_id = a.group_id and h.kind = 'dirty'
    and h.source_id = a.ward_id and h.source_key between first_boundary::text and (a.week_start + 6)::text;
  counts := public.pn_counts(a.caretaker_id, a.starts_on, a.week_start + 5);
  for i in 1 .. cardinality(counts) loop
    k := counts[i];
    boundary := a.starts_on + i;
    if k = 0 and bars = 0 and boundary >= first_boundary then
      insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,occurred_at)
      select a.group_id,'dirty',a.ward_id,boundary::text,coalesce(p.display_name,'Former resident'),p.look,
             (boundary + time '03:00') at time zone 'America/Los_Angeles'
      from (select 1) singleton left join public.profiles p on p.id = a.ward_id and p.group_id = a.group_id;
    end if;
    bars := case when k = 0 then least(3,bars+1) else greatest(0,bars-k) end;
  end loop;
end $$;

create function public.pn_history_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.town_history where group_id = old.group_id and kind = 'dirty'
      and source_id = old.ward_id and source_key between (public.pn_today()+1)::text and (old.week_start+6)::text;
  else
    -- Serialize ring creation with the caretaker's concurrent habit RPC.
    perform 1 from public.profiles where id = new.caretaker_id for no key update;
    -- A delayed rollover cannot certify membership before the ring existed.
    perform public.pn_history_dirty(new, greatest(new.starts_on, public.pn_today()) + 1);
  end if;
  return null;
end $$;
create trigger pn_history_assignment after insert or delete on public.assignments
  for each row execute function public.pn_history_assignment();

create function public.pn_history_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare l public.habit_logs; a public.assignments; gid uuid;
begin
  if tg_op = 'INSERT' then
    l := new;
    insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,occurred_at)
    select p.group_id,'task',l.habit_id,l.day::text,p.display_name,p.look,l.created_at
    from public.profiles p where p.id = l.user_id and p.group_id is not null;
  else
    l := old;
    -- An account deletion cascades through logs. Keep its elapsed history.
    if not exists (select from auth.users where id = l.user_id) then return null; end if;
    -- An undo after a same-day town change still removes the original event.
    delete from public.town_history where kind = 'task' and source_id = l.habit_id and source_key = l.day::text;
  end if;
  select group_id into gid from public.profiles where id = l.user_id;
  select * into a from public.assignments where group_id = gid and caretaker_id = l.user_id
    and week_start = public.pn_week_start(l.day) and starts_on <= l.day;
  if found then perform public.pn_history_dirty(a, public.pn_today() + 1); end if;
  return null;
end $$;
create index town_history_task_undo on public.town_history(source_id,source_key) where kind = 'task';
create trigger pn_history_log after insert or delete on public.habit_logs
  for each row execute function public.pn_history_log();

create function public.pn_history_throw() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,target_name,occurred_at)
  select p.group_id,'tomato',p.id,new.request_id,p.display_name,p.look,t.display_name,now()
  from public.profiles p join public.profiles t on t.group_id = p.group_id
  where p.id = new.actor_id and t.id = new.target_id;
  return null;
end $$;
create trigger pn_history_throw after insert on public.tomato_receipts
  for each row when (new.action = 'throw') execute function public.pn_history_throw();

-- Keep a projected face current until the corresponding 3am boundary.
create function public.pn_history_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.town_history set actor_name = new.display_name, actor_look = new.look
    where group_id = new.group_id and kind = 'dirty' and source_id = new.id and occurred_at > now();
  return null;
end $$;
create trigger pn_history_profile after update of display_name,look on public.profiles
  for each row execute function public.pn_history_profile();

-- An assignment certifies membership after ring creation until week end.
-- Waiting room/practice logs and old, undated tomato receipts are ambiguous.
insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,occurred_at)
select a.group_id,'task',l.habit_id,l.day::text,coalesce(p.display_name,'Former resident'),p.look,l.created_at
from public.habit_logs l join public.assignments a on a.caretaker_id = l.user_id
  and a.week_start = public.pn_week_start(l.day) and l.day >= a.starts_on and l.created_at >= a.created_at
left join public.profiles p on p.id = l.user_id and p.group_id = a.group_id;
select public.pn_history_dirty(a, public.pn_today()+1) from public.assignments a
where a.week_start = public.pn_week_start(public.pn_today());

create function public.pn_history(before_cursor text default null) returns jsonb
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
      select id,kind,actor_name,actor_look,target_name,occurred_at from public.town_history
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
revoke all on function public.pn_history_dirty(public.assignments,date),public.pn_history_assignment(),
  public.pn_history_log(),public.pn_history_throw(),public.pn_history_profile(),public.pn_history(text)
  from public, anon, authenticated;
grant execute on function public.pn_history(text) to authenticated;
