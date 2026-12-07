-- A town where everyone is tied for first all wear crowns.
begin;

create or replace function public.pn_decide_standing(gid uuid, d date) returns boolean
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
  -- Everyone tied at the top wears a crown, even the whole town. One person alone has nobody to beat.
  if n < 2 then crowns := '{}'; end if;
  -- A good week for everyone, or everyone tied: nobody wears the cap.
  if n < 2 or last_pct >= 80 or last_pct = top_pct then dunce := null; end if;
  insert into public.town_standings (group_id, day, week_start, rows, crown_ids, dunce_id)
  values (gid, d, wk, ranked, crowns, dunce) on conflict do nothing;
  return found;
end $$;

commit;
