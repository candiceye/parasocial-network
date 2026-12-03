-- Undo is back, for a price: 1 BUX, and the balance may go below zero.
-- An undo, in one transaction: deletes today's log for your own habit, takes back the meter point
-- that log gave (minimum 0), takes back any BUX that log earned (the earning disappears with the
-- log), charges 1 BUX as a ledger entry, and writes a History event. A splat is never restored
-- or created by an undo. Undoing a log that is already gone does nothing and charges nothing.
-- Only today's game day can be undone, and only the person who checked it.
--
-- NOT applied to production by the author. Apply after the other three 20261126 files.

------------------------------------------------------------------------------
-- Ledger: BUX adjustments that are not earnings or tomato purchases. Nobody reads it directly.
------------------------------------------------------------------------------
create table public.bux_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  delta int not null,                       -- no sign check: the balance may go negative
  reason text not null check (reason in ('undo')),
  habit_id uuid,                            -- no foreign key: the receipt outlives the habit
  day date,
  created_at timestamptz not null default now()
);
create index bux_ledger_user on public.bux_ledger(user_id);
alter table public.bux_ledger enable row level security;
revoke all on public.bux_ledger from public, anon, authenticated;
grant select, insert, update, delete on public.bux_ledger to service_role;

-- BUX earned = BUX stamped on logs plus ledger adjustments. (pn_total_dollars subtracts tomato purchases.)
create or replace function public.pn_earned_dollars(uid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(l.bux) from public.habit_logs l where l.user_id = uid), 0)::int
       + coalesce((select sum(b.delta) from public.bux_ledger b where b.user_id = uid), 0)::int
$$;

-- Mirrors shared/health.ts undoHabit.
create function public.pn_after_undo(clean int, fed int, splatted boolean, meter text,
  out new_clean int, out new_fed int, out new_splatted boolean)
language sql immutable set search_path = '' as $$
  select case when meter = 'clean' then greatest(0, clean - 1) else clean end,
         case when meter = 'fed' then greatest(0, fed - 1) else fed end,
         splatted
$$;
revoke execute on function public.pn_after_undo(int, int, boolean, text) from public, anon;
grant execute on function public.pn_after_undo(int, int, boolean, text) to authenticated;

------------------------------------------------------------------------------
-- History gets an "undo" event.
------------------------------------------------------------------------------
alter table public.town_history drop constraint town_history_kind_check;
alter table public.town_history add constraint town_history_kind_check check (kind in ('task', 'dirty', 'tomato', 'undo'));
alter table public.town_history drop constraint town_history_detail_check;
alter table public.town_history add constraint town_history_detail_check
  check (detail in ('clean', 'fed', 'bux', 'clean1', 'clean0', 'fed1', 'fed0', 'undo'));

------------------------------------------------------------------------------
-- Logs can only be removed by undo_habit (or by deleting the account or the habit itself).
------------------------------------------------------------------------------
create or replace function public.pn_habit_logs_permanent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('pn.undo', true) = old.habit_id::text || ':' || old.day::text then return old; end if;
  if exists (select 1 from auth.users u where u.id = old.user_id) and exists (select 1 from public.habits h where h.id = old.habit_id) then
    raise exception 'Habit logs can only be removed with Undo.';
  end if;
  return old;
end $$;

create table public.undo_receipts (
  user_id uuid not null references auth.users on delete cascade,
  request_id uuid not null,
  habit_id uuid not null,
  day date not null,
  result jsonb not null,
  primary key (user_id, request_id)
);
alter table public.undo_receipts enable row level security;
revoke all on public.undo_receipts from public, anon, authenticated;
grant all on public.undo_receipts to service_role;

create function public.undo_habit(habit uuid, on_day date default null, request_id uuid default gen_random_uuid(), expected_created_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); t date := public.pn_today(); d date := coalesce(on_day, public.pn_today());
  l public.habit_logs; a public.assignments; s public.ward_state; gid uuid; pname text; plook jsonb;
  receipt public.undo_receipts; result jsonb;
  nc int; nf int; ns boolean; money_before int; clean_before int; fed_before int;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  perform p.id from public.profiles p where p.id = uid for no key update;
  if request_id is null then raise exception 'Missing undo request ID.'; end if;
  select * into receipt from public.undo_receipts r where r.user_id = uid and r.request_id = undo_habit.request_id;
  if found then
    if receipt.habit_id <> habit or receipt.day <> d then raise exception 'Undo request ID already used.'; end if;
    return receipt.result;
  end if;
  if not exists (select 1 from public.habits h where h.id = habit and h.user_id = uid) then raise exception 'That habit is not yours.'; end if;
  if d <> t then raise exception 'Only today''s habits can be undone.'; end if;
  select * into l from public.habit_logs hl where hl.habit_id = habit and hl.user_id = uid and hl.day = d for update;
  if not found then
    result := jsonb_build_object('changed', false);
    insert into public.undo_receipts values (uid, request_id, habit, d, result);
    return result;
  end if;
  if expected_created_at is not null and l.created_at <> expected_created_at then
    raise exception 'This habit changed. Refresh and try again.';
  end if;

  money_before := public.pn_total_dollars(uid);
  if l.improves is not null then
    select g.* into a from public.assignments g
      join public.profiles p on p.id = uid and p.group_id = g.group_id
      where g.caretaker_id = uid and g.week_start = public.pn_week_start(d) and g.starts_on <= d;
    if a.ward_id is not null then
      s := public.pn_catch_up(a.group_id, a.week_start, a.ward_id, t);
      if s is not null then
        clean_before := s.clean; fed_before := s.fed;
        select u.new_clean, u.new_fed, u.new_splatted into nc, nf, ns from public.pn_after_undo(s.clean, s.fed, s.splatted, l.improves) u;
        update public.ward_state w set clean = nc, fed = nf, splatted = ns
         where w.group_id = a.group_id and w.week_start = a.week_start and w.ward_id = a.ward_id;
      end if;
    end if;
  end if;

  perform set_config('pn.undo', habit::text || ':' || d::text, true);
  delete from public.habit_logs hl where hl.habit_id = habit and hl.day = d;
  perform set_config('pn.undo', '', true);
  insert into public.bux_ledger (user_id, delta, reason, habit_id, day) values (uid, -1, 'undo', habit, d);

  -- History keeps the original check and adds the undo. The check's key is freed so a re-check can log again.
  update public.town_history set source_key = source_key || ':undone:' || gen_random_uuid()::text
   where kind = 'task' and source_id = habit and source_key = d::text;
  select p.group_id, p.display_name, p.look into gid, pname, plook from public.profiles p where p.id = uid;
  if gid is not null then
    insert into public.town_history (group_id, kind, source_id, source_key, actor_name, actor_look, detail, occurred_at)
    values (gid, 'undo', habit, d::text || ':undo:' || gen_random_uuid()::text, pname, plook, 'undo', now());
  end if;

  result := jsonb_build_object('changed', true, 'improved', l.improves, 'bux_refunded', l.bux,
    'clean_before', clean_before, 'clean', nc, 'fed_before', fed_before, 'fed', nf,
    'dollars_before', money_before, 'dollars', public.pn_total_dollars(uid));
  insert into public.undo_receipts values (uid, request_id, habit, d, result);
  return result;
end $$;
revoke execute on function public.undo_habit(uuid, date, uuid, timestamptz) from public, anon;
grant execute on function public.undo_habit(uuid, date, uuid, timestamptz) to authenticated;

-- Old apps that still send done = false get a clear answer. Undo is its own call now.
create or replace function public.log_habit(habit uuid, done boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if done is not true then raise exception 'Update the app to undo a habit. Undo costs 1 BUX.'; end if;
  return public.log_habit(habit, null::text);
exception when raise_exception then
  if sqlerrm = 'Pick Feed or Clean for this habit.' then raise exception 'Update the app to pick Feed or Clean.'; end if;
  raise;
end $$;
