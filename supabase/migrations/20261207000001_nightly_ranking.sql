-- The caretaker ranking is now decided every night at 3am Pacific from the week so far.
-- Everyone tied on the top percent wears a crown. Only one person wears the dunce cap:
-- the very bottom, with a tie picked at random (the current holder keeps it while still tied).
-- On Monday the standing is the final one for the week that just ended.
begin;

create table public.town_standings (
  group_id uuid not null references public.groups (id) on delete cascade,
  day date not null,            -- the game day these standings apply to
  week_start date not null,     -- the week that was scored
  decided_at timestamptz not null default now(),
  -- Best first: [{caretaker_id, name, look, ward_id, ward_name, pct, place}]. Tied percents share a place.
  rows jsonb not null,
  crown_ids uuid[] not null default '{}',
  dunce_id uuid,
  primary key (group_id, day)
);
alter table public.town_standings enable row level security;
revoke all on public.town_standings from public, anon, authenticated;
grant select, insert, update, delete on public.town_standings to service_role;

-- Carry the latest weekly result over as today's standing, sharing the crown among ties.
insert into public.town_standings (group_id, day, week_start, rows, crown_ids, dunce_id)
select r.group_id, public.pn_today(), r.week_start,
  (select jsonb_agg(e.x || jsonb_build_object('place',
     (select count(*) + 1 from jsonb_array_elements(r.rows) o where (o->>'pct')::int > (e.x->>'pct')::int)) order by e.n)
   from jsonb_array_elements(r.rows) with ordinality e(x, n)),
  case when (r.rows->0->>'pct') = (r.rows->-1->>'pct') then '{}'::uuid[]
       else (select array_agg((x->>'caretaker_id')::uuid) from jsonb_array_elements(r.rows) x where x->>'pct' = r.rows->0->>'pct') end,
  r.dunce_id
from public.week_results r
where r.week_start = public.pn_week_start(public.pn_today()) - 7
on conflict do nothing;

-- Decide one town's standing for a game day. Returns true when this call saved it.
create function public.pn_decide_standing(gid uuid, d date) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ws date := public.pn_week_start(d); wk date; until timestamptz := (d + time '03:00') at time zone 'America/Los_Angeles';
  ranked jsonb; crowns uuid[]; dunce uuid; n int; top_pct int; last_pct int; prev uuid;
begin
  -- Monday looks back at the whole week that just ended. A town's first week has no ranking.
  wk := case when d = ws then ws - 7 else ws end;
  if not exists (select 1 from public.groups g where g.id = gid and g.started_on < wk) and d <> ws then return false; end if;
  select s.dunce_id into prev from public.town_standings s where s.group_id = gid and s.day < d order by s.day desc limit 1;
  with s as materialized (
    select x.caretaker_id, x.ward_id, x.fine_seconds / x.total_seconds as frac,
           x.level_seconds / x.total_seconds as lvl, random() as tie
    from public.pn_week_scores(gid, wk, until) x where x.total_seconds > 0
  ), o as (
    select s.*, round(s.frac * 100)::int as pct,
      -- Last place keeps the cap while still tied at the bottom, so it does not hop around.
      row_number() over (order by s.frac desc, s.lvl desc, (s.caretaker_id is not distinct from prev), s.tie) as pos
    from s
  ), p as (
    select o.*, rank() over (order by o.pct desc) as place from o
  )
  select jsonb_agg(jsonb_build_object('caretaker_id', p.caretaker_id, 'name', c.display_name, 'look', c.look,
           'ward_id', p.ward_id, 'ward_name', w.display_name, 'pct', p.pct, 'place', p.place) order by p.pos),
         coalesce(array_agg(p.caretaker_id order by p.pos) filter (where p.place = 1), '{}'),
         (array_agg(p.caretaker_id order by p.pos desc))[1],
         count(*), max(p.pct), (array_agg(p.pct order by p.pos desc))[1]
    into ranked, crowns, dunce, n, top_pct, last_pct
  from p join public.profiles c on c.id = p.caretaker_id join public.profiles w on w.id = p.ward_id;
  if coalesce(n, 0) = 0 then return false; end if;
  -- Nobody to beat: one person alone, or everyone tied.
  if n < 2 or cardinality(crowns) = n then crowns := '{}'; end if;
  -- A good week for everyone, or everyone tied: nobody wears the cap.
  if n < 2 or last_pct >= 80 or last_pct = top_pct then dunce := null; end if;
  insert into public.town_standings (group_id, day, week_start, rows, crown_ids, dunce_id)
  values (gid, d, wk, ranked, crowns, dunce) on conflict do nothing;
  return found;
end $$;

-- Called by the 10 minute tick. Each started town gets today's standing once.
create function public.pn_decide_standings() returns int
language plpgsql security definer set search_path = '' as $$
declare g record; d date := public.pn_today(); n int := 0;
begin
  for g in select id from public.groups where current_week is not null loop
    continue when exists (select 1 from public.town_standings s where s.group_id = g.id and s.day = d);
    if public.pn_decide_standing(g.id, d) then n := n + 1; end if;
  end loop;
  return n;
end $$;

drop function public.pn_decide_boards();
drop function public.pn_decide_board(uuid, date);

-- The caller's town's latest standing from the last two days.
create or replace function public.pn_board() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; r public.town_standings;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid;
  if gid is null or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then return null; end if;
  select * into r from public.town_standings s
   where s.group_id = gid and s.day >= public.pn_today() - 1 order by s.day desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('day', r.day, 'week_start', r.week_start, 'decided_at', r.decided_at, 'rows', r.rows,
    'crown_ids', to_jsonb(r.crown_ids), 'dunce_id', r.dunce_id);
end $$;

revoke execute on function public.pn_decide_standing(uuid, date), public.pn_decide_standings() from public, anon, authenticated;
grant execute on function public.pn_decide_standings() to service_role;

commit;
