-- Caretaker leaderboard. Every change to a ward's meters is logged with its time, so the
-- share of the week a ward spent doing fine (Clean and Fed both 2 or more) can be scored.
-- On Sunday at noon Pacific the week is decided: first place gets the crown, and last
-- place gets the dunce cap unless they still kept their ward fine 80% of the time.
begin;

create table public.ward_state_log (
  id bigint generated always as identity primary key,
  group_id uuid not null,
  week_start date not null,
  ward_id uuid not null,
  at timestamptz not null,
  clean int not null,
  fed int not null,
  splatted boolean not null,
  -- Drains after this game day had not been applied yet when the row was written.
  drained_through date not null,
  foreign key (group_id, week_start, ward_id) references public.assignments (group_id, week_start, ward_id) on delete cascade
);
create index ward_state_log_ward on public.ward_state_log (group_id, week_start, ward_id, id);

create table public.week_results (
  group_id uuid not null references public.groups (id) on delete cascade,
  week_start date not null,
  decided_at timestamptz not null default now(),
  -- Best first: [{caretaker_id, name, look, ward_id, ward_name, pct}]. Names and looks are a snapshot.
  rows jsonb not null,
  crown_id uuid,
  dunce_id uuid,
  primary key (group_id, week_start)
);

alter table public.ward_state_log enable row level security;
alter table public.week_results enable row level security;
revoke all on public.ward_state_log, public.week_results from public, anon, authenticated;
grant select, insert, update, delete on public.ward_state_log, public.week_results to service_role;

create function public.pn_ward_state_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ward_state_log (group_id, week_start, ward_id, at, clean, fed, splatted, drained_through)
  values (new.group_id, new.week_start, new.ward_id, clock_timestamp(), new.clean, new.fed, new.splatted, new.drained_through);
  return null;
end $$;
create trigger pn_ward_state_log after insert or update on public.ward_state
  for each row execute function public.pn_ward_state_log();

-- Wards already in this week's ring are scored from now on.
insert into public.ward_state_log (group_id, week_start, ward_id, at, clean, fed, splatted, drained_through)
select s.group_id, s.week_start, s.ward_id, now(), s.clean, s.fed, s.splatted, s.drained_through
from public.ward_state s join public.groups g on g.id = s.group_id and g.current_week = s.week_start;

-- Seconds each ward spent doing fine, from the first logged state to `until`.
-- Each logged state holds until the next one, draining at every 3am Pacific boundary
-- it had not applied yet. A tomato's Clean point does not count against the caretaker
-- while the splat is still on. `level_seconds` (meter points held over time) breaks ties.
create function public.pn_week_scores(gid uuid, wk date, until timestamptz)
returns table (caretaker_id uuid, ward_id uuid, fine_seconds double precision, level_seconds double precision, total_seconds double precision)
language plpgsql stable security definer set search_path = '' as $$
declare a record; r record; c int; f int; ce int; dt date; b timestamptz; cur timestamptz; seg_end timestamptz; span double precision;
begin
  for a in select x.caretaker_id, x.ward_id from public.assignments x where x.group_id = gid and x.week_start = wk loop
    caretaker_id := a.caretaker_id; ward_id := a.ward_id;
    fine_seconds := 0; level_seconds := 0; total_seconds := 0;
    for r in
      select l.at, l.clean, l.fed, l.splatted, l.drained_through, lead(l.at) over (order by l.id) as next_at
      from public.ward_state_log l
      where l.group_id = gid and l.week_start = wk and l.ward_id = a.ward_id
      order by l.id
    loop
      seg_end := least(coalesce(r.next_at, until), until);
      continue when r.at >= seg_end;
      c := r.clean; f := r.fed; cur := r.at; dt := r.drained_through;
      loop
        dt := dt + 1;
        b := (dt + time '03:00') at time zone 'America/Los_Angeles';
        -- Sunday is the last drain of a week. Monday's boundary is the reset.
        if dt > wk + 6 or b >= seg_end then b := seg_end; end if;
        b := greatest(b, cur);
        span := extract(epoch from b - cur);
        ce := least(3, c + case when r.splatted then 1 else 0 end);
        total_seconds := total_seconds + span;
        level_seconds := level_seconds + span * (ce + f);
        if ce >= 2 and f >= 2 then fine_seconds := fine_seconds + span; end if;
        exit when b >= seg_end;
        c := greatest(0, c - 1); f := greatest(0, f - 1); cur := b;
      end loop;
    end loop;
    return next;
  end loop;
end $$;

-- Decide one town's week. Returns true when a result was saved by this call.
create function public.pn_decide_board(gid uuid, wk date) returns boolean
language plpgsql security definer set search_path = '' as $$
declare until timestamptz := (wk + 6 + time '12:00') at time zone 'America/Los_Angeles';
  ranked jsonb; crown uuid; dunce uuid; n int; last_pct int;
begin
  with s as materialized (
    select x.caretaker_id, x.ward_id, x.fine_seconds / x.total_seconds as frac,
           x.level_seconds / x.total_seconds as lvl, random() as tie
    from public.pn_week_scores(gid, wk, until) x where x.total_seconds > 0
  ), o as (
    select s.*, round(s.frac * 100)::int as pct, row_number() over (order by s.frac desc, s.lvl desc, s.tie) as place from s
  )
  select jsonb_agg(jsonb_build_object('caretaker_id', o.caretaker_id, 'name', c.display_name, 'look', c.look,
           'ward_id', o.ward_id, 'ward_name', w.display_name, 'pct', o.pct) order by o.place),
         (array_agg(o.caretaker_id order by o.place))[1],
         (array_agg(o.caretaker_id order by o.place desc))[1],
         count(*), (array_agg(o.pct order by o.place desc))[1]
    into ranked, crown, dunce, n, last_pct
  from o join public.profiles c on c.id = o.caretaker_id join public.profiles w on w.id = o.ward_id;
  if coalesce(n, 0) = 0 then return false; end if;
  -- One person looking after themself has nobody to beat.
  if n < 2 then crown := null; dunce := null; end if;
  -- A good week for everyone: nobody wears the cap.
  if last_pct >= 80 then dunce := null; end if;
  insert into public.week_results (group_id, week_start, rows, crown_id, dunce_id)
  values (gid, wk, ranked, crown, dunce) on conflict do nothing;
  return found;
end $$;

-- Called by the 10 minute tick. Decides this week from Sunday noon, and catches up last week if it was missed.
create function public.pn_decide_boards() returns int
language plpgsql security definer set search_path = '' as $$
declare g record; wk date; n int := 0;
begin
  for g in select id, current_week from public.groups where current_week is not null loop
    foreach wk in array array[g.current_week, g.current_week - 7] loop
      continue when now() < (wk + 6 + time '12:00') at time zone 'America/Los_Angeles';
      continue when exists (select 1 from public.week_results r where r.group_id = g.id and r.week_start = wk);
      if public.pn_decide_board(g.id, wk) then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $$;

-- The latest result for the caller's current town. The crown and cap last until the next result.
create function public.pn_board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; r public.week_results;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid;
  if gid is null or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then return null; end if;
  select * into r from public.week_results w
   where w.group_id = gid and w.week_start >= public.pn_week_start(public.pn_today()) - 7
   order by w.week_start desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('week_start', r.week_start, 'decided_at', r.decided_at, 'rows', r.rows,
    'crown_id', r.crown_id, 'dunce_id', r.dunce_id);
end $$;

revoke execute on function public.pn_ward_state_log(), public.pn_week_scores(uuid, date, timestamptz),
  public.pn_decide_board(uuid, date), public.pn_decide_boards(), public.pn_board() from public, anon, authenticated;
grant execute on function public.pn_decide_boards() to service_role;
grant execute on function public.pn_board() to authenticated;

commit;
