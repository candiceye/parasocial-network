-- Character health: two meters, Clean and Fed (0 to 3 each), replace the single "bars" rule.
-- Part 1 of 3: tables, pure rules, and the per-week state row.
--
-- State can no longer be computed from counts, because a habit now lets the person
-- choose Feed or Clean. So each ward gets one stored row per week (ward_state), changed
-- only by security definer functions. Drains (one per 3am game day boundary) are applied
-- lazily and idempotently: the row remembers `drained_through`, and whoever touches it
-- first (cron at 3:10am, a habit, a tomato) applies the boundaries still owed.
-- Reads compute the same result without writing.
--
-- NOT applied to production by the author. Apply the three 20261126 files in order.

------------------------------------------------------------------------------
-- Habit logs remember which meter they improved (or that they earned a BUX)
------------------------------------------------------------------------------
alter table public.habit_logs
  add column improves text check (improves in ('clean', 'fed')),
  add column bux int not null default 0 check (bux in (0, 1)),
  add constraint habit_logs_one_effect check (improves is null or bux = 0);

-- Keep every existing BUX balance exactly as it was. The old rule earned a BUX for each
-- habit beyond the bars it cleared that day, so replay it once and stamp those logs.
do $$
declare a record; c int[]; bars int; k int; clr int; earn int; completed int; last_day date; d date;
begin
  for a in select * from public.assignments order by group_id, week_start, caretaker_id loop
    last_day := least(public.pn_today(), a.week_start + 6);
    if last_day < a.starts_on then continue; end if;
    completed := greatest(0, least(public.pn_today() - 1, a.week_start + 6) - a.starts_on + 1);
    c := public.pn_counts(a.caretaker_id, a.starts_on, last_day);
    bars := 0;
    for i in 1 .. coalesce(array_length(c, 1), 0) loop
      k := coalesce(c[i], 0);
      clr := least(bars, k);
      bars := bars - clr;
      earn := k - clr;
      d := a.starts_on + i - 1;
      if earn > 0 then
        update public.habit_logs set bux = 1 where (habit_id, day) in (
          select l.habit_id, l.day from public.habit_logs l where l.user_id = a.caretaker_id and l.day = d
          order by l.created_at, l.habit_id offset clr limit earn);
      end if;
      if i <= completed and k = 0 then bars := least(3, bars + 1); end if;
    end loop;
  end loop;
end $$;

-- The stamped logs must reproduce every old balance, or this migration stops.
do $$
declare bad record;
begin
  select u.id, public.pn_earned_dollars(u.id) as old_total, coalesce(sum(l.bux), 0)::int as new_total into bad
  from auth.users u left join public.habit_logs l on l.user_id = u.id
  group by u.id having public.pn_earned_dollars(u.id) <> coalesce(sum(l.bux), 0)::int limit 1;
  if found then raise exception 'BUX backfill mismatch for %: % vs %', bad.id, bad.old_total, bad.new_total; end if;
end $$;

-- From now on BUX earned is just the stamped logs.
create or replace function public.pn_earned_dollars(uid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.bux), 0)::int from public.habit_logs l where l.user_id = uid
$$;

------------------------------------------------------------------------------
-- Pure rules. Mirror shared/health.ts (habitEffect, applyHabit, drain, canThrowTomato, throwTomato).
------------------------------------------------------------------------------
-- 'bux' (both full), 'clean' or 'fed' (the other one is full, so the habit goes to this one), 'choose'.
create function public.pn_habit_effect(clean int, fed int) returns text
language sql immutable set search_path = '' as $$
  select case when clean >= 3 and fed >= 3 then 'bux' when clean >= 3 then 'fed' when fed >= 3 then 'clean' else 'choose' end
$$;

create function public.pn_after_habit(clean int, fed int, splatted boolean, meter text,
  out new_clean int, out new_fed int, out new_splatted boolean)
language plpgsql immutable set search_path = '' as $$
begin
  if meter = 'clean' and clean < 3 then
    new_clean := clean + 1; new_fed := fed; new_splatted := false;
  elsif meter = 'fed' and fed < 3 then
    new_clean := clean; new_fed := fed + 1; new_splatted := splatted;
  else
    raise exception 'That meter is already full.';
  end if;
end $$;

create function public.pn_after_drain(clean int, fed int, splatted boolean, days int,
  out new_clean int, out new_fed int, out new_splatted boolean)
language sql immutable set search_path = '' as $$
  select greatest(0, clean - days), greatest(0, fed - days), splatted
$$;

create function public.pn_can_throw(clean int, splatted boolean) returns boolean
language sql immutable set search_path = '' as $$ select clean > 0 and not splatted $$;

create function public.pn_after_throw(clean int, fed int, splatted boolean,
  out new_clean int, out new_fed int, out new_splatted boolean)
language plpgsql immutable set search_path = '' as $$
begin
  if not public.pn_can_throw(clean, splatted) then raise exception 'This character cannot be tomatoed.'; end if;
  new_clean := clean - 1; new_fed := fed; new_splatted := true;
end $$;

-- How many 3am boundaries a stored row still owes as of a game day (capped at Sunday).
create function public.pn_drain_count(drained_through date, week_start date, as_of date) returns int
language sql immutable set search_path = '' as $$
  select greatest(0, least(as_of, week_start + 6) - drained_through)
$$;

------------------------------------------------------------------------------
-- Stored state: one row per ward per week. Nobody reads or writes it directly.
------------------------------------------------------------------------------
create table public.ward_state (
  group_id uuid not null,
  week_start date not null,
  ward_id uuid not null,
  clean int not null default 3 check (clean between 0 and 3),
  fed int not null default 3 check (fed between 0 and 3),
  splatted boolean not null default false,
  -- The last game day whose 3am boundary has been applied. The first drain is the boundary after this.
  drained_through date not null,
  primary key (group_id, week_start, ward_id),
  foreign key (group_id, week_start, ward_id) references public.assignments (group_id, week_start, ward_id) on delete cascade,
  -- A tomato always drops Clean, and only a Clean habit removes the splat.
  check (not splatted or clean < 3)
);

-- Meters that a drain took to 1 or 0. Drives the push notifications, one per transition.
create table public.meter_events (
  group_id uuid not null,
  week_start date not null,
  ward_id uuid not null,
  boundary date not null,          -- the game day that began at this 3am boundary
  meter text not null check (meter in ('clean', 'fed')),
  level int not null check (level in (0, 1)),
  primary key (group_id, week_start, ward_id, boundary, meter),
  foreign key (group_id, week_start, ward_id) references public.assignments (group_id, week_start, ward_id) on delete cascade
);

alter table public.ward_state enable row level security;
alter table public.meter_events enable row level security;
-- No policies and no grants: everything people see comes from pn_town(), which applies owed drains.
revoke all on public.ward_state, public.meter_events from public, anon, authenticated;
grant select, insert, update, delete on public.ward_state, public.meter_events to service_role;

-- A new assignment (Monday ring, or a group's Start) starts at 3/3. The first drain is the first
-- boundary after the ring exists, so the first day is always a full shiny day.
create function public.pn_ward_state_init() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ward_state (group_id, week_start, ward_id, drained_through)
  values (new.group_id, new.week_start, new.ward_id, greatest(new.starts_on, public.pn_today()));
  return null;
end $$;
create trigger pn_ward_state_init after insert on public.assignments
  for each row execute function public.pn_ward_state_init();

-- Characters in the ring right now start at 3/3 with no splat at the moment of this migration.
insert into public.ward_state (group_id, week_start, ward_id, drained_through)
select a.group_id, a.week_start, a.ward_id, greatest(a.starts_on, public.pn_today())
from public.assignments a join public.groups g on g.id = a.group_id and g.current_week = a.week_start;

revoke execute on function public.pn_habit_effect(int, int), public.pn_after_habit(int, int, boolean, text),
  public.pn_after_drain(int, int, boolean, int), public.pn_can_throw(int, boolean),
  public.pn_after_throw(int, int, boolean), public.pn_drain_count(date, date, date),
  public.pn_ward_state_init(), public.pn_earned_dollars(uuid) from public, anon, authenticated;
-- The pure rules are safe to call. The live parity test uses them.
grant execute on function public.pn_habit_effect(int, int), public.pn_after_habit(int, int, boolean, text),
  public.pn_after_drain(int, int, boolean, int), public.pn_can_throw(int, boolean),
  public.pn_after_throw(int, int, boolean) to authenticated;
