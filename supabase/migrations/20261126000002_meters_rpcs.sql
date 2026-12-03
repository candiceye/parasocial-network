-- Character health, part 2 of 3: the RPCs people and cron call.

------------------------------------------------------------------------------
-- Apply owed drains. Locks the row, applies each 3am boundary since the last one, and records
-- every meter that reached 1 or 0 (for pushes and History). Safe to call any number of times.
------------------------------------------------------------------------------
create function public.pn_catch_up(gid uuid, wk date, wid uuid, as_of date) returns public.ward_state
language plpgsql security definer set search_path = '' as $$
declare s public.ward_state; b date; before_clean int; before_fed int; pn text; plook jsonb;
begin
  select * into s from public.ward_state w where w.group_id = gid and w.week_start = wk and w.ward_id = wid for update;
  if not found then return null; end if;
  if public.pn_drain_count(s.drained_through, wk, as_of) = 0 then return s; end if;
  select p.display_name, p.look into pn, plook from public.profiles p where p.id = wid and p.group_id = gid;
  for b in select d::date from generate_series(s.drained_through + 1, least(as_of, wk + 6), interval '1 day') d loop
    before_clean := s.clean; before_fed := s.fed;
    select d.new_clean, d.new_fed into s.clean, s.fed from public.pn_after_drain(s.clean, s.fed, s.splatted, 1) d;
    if s.clean < before_clean and s.clean <= 1 then
      insert into public.meter_events (group_id, week_start, ward_id, boundary, meter, level) values (gid, wk, wid, b, 'clean', s.clean) on conflict do nothing;
      insert into public.town_history (group_id, kind, source_id, source_key, actor_name, actor_look, detail, occurred_at)
      values (gid, 'dirty', wid, b::text || ':clean', coalesce(pn, 'Former resident'), plook, 'clean' || s.clean,
              (b + time '03:00') at time zone 'America/Los_Angeles') on conflict do nothing;
    end if;
    if s.fed < before_fed and s.fed <= 1 then
      insert into public.meter_events (group_id, week_start, ward_id, boundary, meter, level) values (gid, wk, wid, b, 'fed', s.fed) on conflict do nothing;
      insert into public.town_history (group_id, kind, source_id, source_key, actor_name, actor_look, detail, occurred_at)
      values (gid, 'dirty', wid, b::text || ':fed', coalesce(pn, 'Former resident'), plook, 'fed' || s.fed,
              (b + time '03:00') at time zone 'America/Los_Angeles') on conflict do nothing;
    end if;
  end loop;
  s.drained_through := least(as_of, wk + 6);
  update public.ward_state w set clean = s.clean, fed = s.fed, drained_through = s.drained_through
   where w.group_id = gid and w.week_start = wk and w.ward_id = wid;
  return s;
end $$;

------------------------------------------------------------------------------
-- Cron: apply every owed drain in running weeks, then list the meters that reached 1 or 0
-- at the boundary that began game day d, with the caretaker to nudge.
------------------------------------------------------------------------------
create function public.pn_meter_events(d date)
returns table (group_id uuid, ward_id uuid, caretaker_id uuid, meter text, level int)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.pn_catch_up(s.group_id, s.week_start, s.ward_id, d)
  from public.ward_state s join public.groups g on g.id = s.group_id and g.current_week = s.week_start
  where s.week_start = public.pn_week_start(d) and public.pn_drain_count(s.drained_through, s.week_start, d) > 0
  order by s.group_id, s.week_start, s.ward_id;
  return query
    select e.group_id, e.ward_id, a.caretaker_id, e.meter, e.level
    from public.meter_events e
    join public.assignments a on a.group_id = e.group_id and a.week_start = e.week_start and a.ward_id = e.ward_id
    where e.boundary = d
    order by e.group_id, e.ward_id, e.meter;
end $$;

drop function public.pn_bar_events(date);
revoke execute on function public.pn_catch_up(uuid, date, uuid, date), public.pn_meter_events(date) from public, anon, authenticated;
grant execute on function public.pn_meter_events(date) to service_role;

------------------------------------------------------------------------------
-- Check off a habit. (Undo is a separate call, undo_habit, added in the fourth file.) The server decides what the habit does:
--   both meters below 3: the person chooses (improves = 'clean' or 'fed', required)
--   one meter at 3: the habit goes to the other one automatically (improves may be omitted)
--   both at 3: the habit earns 1 BUX (improves must be omitted)
--   no ward this week (waiting room or bus stop): practice, nothing changes
-- Returns what happened so the app can react.
------------------------------------------------------------------------------
create function public.log_habit(habit uuid, improves text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); t date := public.pn_today();
  a public.assignments; s public.ward_state; effect text; meter text; money_before int;
  nc int; nf int; ns boolean;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  perform p.id from public.profiles p where p.id = uid for no key update;
  if improves is not null and improves not in ('clean', 'fed') then raise exception 'Choose Feed or Clean.'; end if;
  if not exists (select 1 from public.habits h where h.id = habit and h.user_id = uid and h.starts_on <= t and (h.ends_on is null or h.ends_on > t)) then
    raise exception 'That habit is not active today.';
  end if;
  select g.* into a from public.assignments g
    join public.profiles p on p.id = uid and p.group_id = g.group_id
    where g.caretaker_id = uid and g.week_start = public.pn_week_start(t) and g.starts_on <= t;

  if exists (select 1 from public.habit_logs l where l.habit_id = habit and l.day = t) then
    -- Already checked today. Nothing changes.
    return jsonb_build_object('changed', false, 'ward', a.ward_id);
  end if;
  if a.ward_id is null then
    insert into public.habit_logs (habit_id, user_id, day) values (habit, uid, t);
    return jsonb_build_object('changed', true, 'ward', null);
  end if;

  s := public.pn_catch_up(a.group_id, a.week_start, a.ward_id, t);
  effect := public.pn_habit_effect(s.clean, s.fed);
  if effect = 'choose' then
    if improves is null then raise exception 'Pick Feed or Clean for this habit.'; end if;
    meter := improves;
  elsif effect = 'bux' then
    if improves is not null then raise exception 'Both meters are already full.'; end if;
  else
    if improves is not null and improves <> effect then raise exception 'That meter is already full.'; end if;
    meter := effect;
  end if;

  money_before := public.pn_total_dollars(uid);
  insert into public.habit_logs (habit_id, user_id, day, improves, bux)
  values (habit, uid, t, meter, case when effect = 'bux' then 1 else 0 end);
  if meter is not null then
    select h.new_clean, h.new_fed, h.new_splatted into nc, nf, ns from public.pn_after_habit(s.clean, s.fed, s.splatted, meter) h;
    update public.ward_state w set clean = nc, fed = nf, splatted = ns
     where w.group_id = a.group_id and w.week_start = a.week_start and w.ward_id = a.ward_id;
  else
    nc := s.clean; nf := s.fed; ns := s.splatted;
  end if;
  return jsonb_build_object('changed', true, 'ward', a.ward_id, 'improved', meter, 'auto', effect <> 'choose',
    'clean_before', s.clean, 'clean', nc, 'fed_before', s.fed, 'fed', nf,
    'splat_cleared', (meter = 'clean' and s.splatted),
    'dollars_before', money_before, 'dollars', public.pn_total_dollars(uid));
end $$;

-- The old two argument version only exists so an out of date app gets a clear answer, never an undo by this route.
create or replace function public.log_habit(habit uuid, done boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if done is not true then raise exception 'Habits cannot be undone.'; end if;
  return public.log_habit(habit, null::text);
exception when raise_exception then
  if sqlerrm = 'Pick Feed or Clean for this habit.' then raise exception 'Update the app to pick Feed or Clean.'; end if;
  raise;
end $$;

-- Habit logs are permanent here. Only deleting an account, or the habit itself (which cannot happen
-- once it has history), takes logs away. The fourth file lets undo_habit remove its own log.
create function public.pn_habit_logs_permanent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users u where u.id = old.user_id) and exists (select 1 from public.habits h where h.id = old.habit_id) then
    raise exception 'Habits cannot be undone.';
  end if;
  return old;
end $$;
create trigger pn_habit_logs_permanent before delete on public.habit_logs
  for each row execute function public.pn_habit_logs_permanent();

revoke execute on function public.log_habit(uuid, text), public.log_habit(uuid, boolean), public.pn_habit_logs_permanent() from public, anon;
grant execute on function public.log_habit(uuid, text), public.log_habit(uuid, boolean) to authenticated;

------------------------------------------------------------------------------
-- Tomatoes. Hits now live on the ward's weekly state (Clean down by one plus a splat).
-- Buying and receipts are unchanged. Throws are rejected for anyone not in this week's ring,
-- at Clean 0, or already splatted (those return false, like before, and cost nothing).
------------------------------------------------------------------------------
create or replace function public.pn_tomato_action(request_id text, target_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  town_id uuid;
  wk date;
  receipt public.tomato_receipts;
  outcome text;
  s public.ward_state;
begin
  if actor is null then raise exception 'Not signed in.'; end if;
  if request_id is null or length(request_id) not between 1 and 128 then
    raise exception 'Invalid request ID.';
  end if;
  perform p.id from public.profiles p where p.id in (actor, target_id)
    order by p.id for no key update;
  select * into receipt from public.tomato_receipts r
    where r.actor_id = actor and r.request_id = $1;
  if found then
    if receipt.target_id is distinct from target_id then raise exception 'Request ID already used.'; end if;
    return receipt.action <> 'already_hit';
  end if;
  select p.group_id into town_id from public.profiles p where p.id = actor;
  if town_id is null then raise exception 'Join a town first.'; end if;
  if target_id is null then
    if public.pn_total_dollars(actor) < 2 then raise exception 'You need 2 BUX.'; end if;
    outcome := 'buy';
  else
    if actor = target_id or not exists (
      select 1 from public.profiles p where p.id = target_id and p.group_id = town_id
    ) then raise exception 'Choose another member of your town.'; end if;
    select g.current_week into wk from public.groups g where g.id = town_id;
    s := public.pn_catch_up(town_id, wk, $2, public.pn_today());
    if s is null then raise exception 'They''re at the bus stop. Tomatoes only reach people in town this week.'; end if;
    if s.splatted then
      outcome := 'already_hit';
    elsif s.clean = 0 then
      raise exception 'Their Clean is already at 0.';
    else
      if public.pn_tomatoes(actor) < 1 then raise exception 'You need a tomato.'; end if;
      update public.ward_state w set clean = s.clean - 1, splatted = true
       where w.group_id = town_id and w.week_start = wk and w.ward_id = $2;
      outcome := 'throw';
    end if;
  end if;
  insert into public.tomato_receipts (actor_id, request_id, target_id, action)
    values (actor, $1, $2, outcome);
  return outcome <> 'already_hit';
end $$;

drop table public.tomato_hits;

------------------------------------------------------------------------------
-- The town screen. Same shape as before, with clean / fed / tomatoed in place of bars.
-- Meters are null for anyone not in this week's ring (the bus stop has none).
------------------------------------------------------------------------------
create or replace function public.pn_town() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); ws date := public.pn_week_start(t);
        me record; g record; members jsonb; ring_week date;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select * into me from public.profiles where id = uid;
  if not found then return jsonb_build_object('today', t, 'week_start', ws, 'me', null); end if;
  select * into g from public.groups where id = me.group_id;
  ring_week := coalesce(g.current_week, ws);

  select coalesce(jsonb_agg(m order by (m->>'slot')::int), '[]'::jsonb) into members from (
    select jsonb_build_object(
      'id', p.id, 'name', p.display_name, 'pronouns', p.pronouns, 'look', p.look, 'slot', p.slot,
      'leaving', p.leaving,
      'ready', (p.look is not null and public.pn_active_habit_count(p.id, t) > 0),
      'in_ring', (asg_c.caretaker_id is not null),
      'ward_id', asg_c.ward_id,
      'caretaker_id', asg_w.caretaker_id,
      'tomatoed', coalesce(case when st.ward_id is not null then st.splatted end, false),
      'clean', case when st.ward_id is not null then greatest(0, st.clean - public.pn_drain_count(st.drained_through, st.week_start, t)) end,
      'fed', case when st.ward_id is not null then greatest(0, st.fed - public.pn_drain_count(st.drained_through, st.week_start, t)) end,
      'dollars', public.pn_total_dollars(p.id),
      'habit_names', (select coalesce(jsonb_agg(h.name order by h.position, h.id), '[]'::jsonb)
        from public.habits h where h.user_id = p.id and h.starts_on <= t
          and (h.ends_on is null or h.ends_on > t)),
      'days', (
        select jsonb_agg(jsonb_build_object(
          'day', d::date,
          'done', case when d::date <= t then (select count(*) from public.habit_logs hl where hl.user_id = p.id and hl.day = d::date) end,
          'total', public.pn_active_habit_count(p.id, d::date)) order by d)
        from generate_series(ws, ws + 6, interval '1 day') d)
    ) m
    from public.profiles p
    left join public.assignments asg_c on asg_c.group_id = p.group_id and asg_c.week_start = ring_week and asg_c.caretaker_id = p.id
    left join public.assignments asg_w on asg_w.group_id = p.group_id and asg_w.week_start = ring_week and asg_w.ward_id = p.id
    left join public.ward_state st on st.group_id = p.group_id and st.week_start = ring_week and st.ward_id = p.id
    where p.group_id = me.group_id and me.group_id is not null
  ) s;

  return jsonb_build_object(
    'today', t, 'week_start', ws,
    'me', jsonb_build_object('id', me.id, 'name', me.display_name, 'pronouns', me.pronouns, 'look', me.look,
                             'tomatoes', public.pn_tomatoes(uid), 'group_id', me.group_id, 'leaving', me.leaving, 'reveal_seen_week', me.reveal_seen_week),
    'group', case when g.id is null then null else jsonb_build_object(
      'id', g.id, 'name', g.name, 'invite_code', g.invite_code, 'creator_id', g.creator_id,
      'started_on', g.started_on, 'current_week', g.current_week,
      'needs_rollover', (g.current_week is not null and g.current_week < ws)) end,
    'members', members,
    'last_ring', (select coalesce(jsonb_agg(jsonb_build_object('caretaker_id', caretaker_id, 'ward_id', ward_id)), '[]'::jsonb)
                  from public.assignments where group_id = me.group_id and week_start = ring_week - 7)
  );
end $$;

------------------------------------------------------------------------------
-- The old bar rules are gone.
------------------------------------------------------------------------------
drop function public.pn_assignment_state(date, date, uuid, date);
drop function public.pn_sim(int[], int);
