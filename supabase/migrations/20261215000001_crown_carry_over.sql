-- A crown is for a real leader. Up to 3 people tied for first share it. When more than 3 are tied
-- (every bar is full after Monday's refill, so the whole town sits at 100% on Tuesday), the last
-- winners keep the crown until the tie breaks. Before this, everyone tied for first wore one.
begin;

CREATE OR REPLACE FUNCTION public.pn_decide_standing(gid uuid, d date)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ws date := public.pn_week_start(d); wk date; until timestamptz := (d + time '03:00') at time zone 'America/Los_Angeles';
  ranked jsonb; crowns uuid[]; carried uuid[]; dunce uuid; n int; top_pct int; last_pct int; prev uuid;
begin
  -- Monday looks back at the whole week that just ended. A town's first week has no ranking.
  wk := case when d = ws then ws - 7 else ws end;
  if not exists (select 1 from public.groups g where g.id = gid and g.started_on < wk) and d <> ws then return false; end if;
  select s.dunce_id into prev from public.town_standings s where s.group_id = gid and s.day < d order by s.day desc limit 1;
  with s as materialized (
    -- The score is how full the ward's two bars were on average: both full all week is 100%, both at 2 is 67%.
    select x.caretaker_id, x.ward_id, x.level_seconds / (6 * x.total_seconds) as frac, random() as tie
    from public.pn_week_scores(gid, wk, until) x where x.total_seconds > 0
  ), o as (
    select s.*, round(s.frac * 100)::int as pct,
      -- Last place keeps the cap while still tied at the bottom, so it does not hop around.
      row_number() over (order by s.frac desc, (s.caretaker_id is not distinct from prev), s.tie) as pos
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
  -- One person alone has nobody to beat.
  if n < 2 then crowns := '{}'; end if;
  -- Up to 3 people tied at the top share the crown. With more than 3 tied (early in the week, when every
  -- bar is still full) there is no real leader yet, so the last winners keep it, if they are still ranked.
  if cardinality(crowns) > 3 then
    select s.crown_ids into carried from public.town_standings s
      where s.group_id = gid and s.day < d and cardinality(s.crown_ids) <= 3 order by s.day desc limit 1;
    select coalesce(array_agg(c), '{}') into crowns from unnest(coalesce(carried, '{}'::uuid[])) c
      where exists (select 1 from jsonb_array_elements(ranked) r where (r->>'caretaker_id')::uuid = c);
  end if;
  -- A good week for everyone, or everyone tied: nobody wears the cap.
  if n < 2 or last_pct >= 70 or last_pct = top_pct then dunce := null; end if;
  insert into public.town_standings (group_id, day, week_start, rows, crown_ids, dunce_id)
  values (gid, d, wk, ranked, crowns, dunce) on conflict do nothing;
  return found;
end $function$;

-- Standings saved under the old rule: redo the crowns of any day with more than 3, oldest first.
do $$
declare r record; carried uuid[];
begin
  for r in select s.group_id, s.day, s.rows from public.town_standings s where cardinality(s.crown_ids) > 3 order by s.day loop
    select s.crown_ids into carried from public.town_standings s
      where s.group_id = r.group_id and s.day < r.day and cardinality(s.crown_ids) <= 3 order by s.day desc limit 1;
    update public.town_standings t set crown_ids = (
      select coalesce(array_agg(c), '{}') from unnest(coalesce(carried, '{}'::uuid[])) c
      where exists (select 1 from jsonb_array_elements(r.rows) x where (x->>'caretaker_id')::uuid = c))
    where t.group_id = r.group_id and t.day = r.day;
    carried := null;
  end loop;
end $$;

commit;
