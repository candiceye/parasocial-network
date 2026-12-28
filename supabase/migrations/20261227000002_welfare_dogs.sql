-- Welfare dogs. A caretaker who can afford to help their ward, but has left them stinky or
-- hungry for a full day, gets three dogs outside their home. Anyone in the town can tap the
-- dogs and see what that caretaker is holding. This is the one place another person's BUX,
-- Food and Soap are shown.
begin;

-- When the ward's meter last dropped to 1 or less and has stayed there since, or null when
-- it is 2 or more right now. Walks the week's logged states: each holds until the next one,
-- draining by 1 at every 3am Pacific boundary after its drained_through.
create function public.pn_low_since(gid uuid, wk date, wid uuid, meter text, as_of timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare r record; since timestamptz; seen boolean := false; pv int; pd date; tb timestamptz; v_at int;
begin
  for r in
    select l.at, case when meter = 'clean' then l.clean else l.fed end as v, l.drained_through
    from public.ward_state_log l
    where l.group_id = gid and l.week_start = wk and l.ward_id = wid and l.at <= as_of
    order by l.id
  loop
    -- The previous state may have drained low before this one was written.
    if seen and since is null and pv >= 2 then
      tb := ((pd + (pv - 1)) + time '03:00') at time zone 'America/Los_Angeles';
      if tb <= r.at then since := tb; end if;
    end if;
    -- This state as it stood when it was written.
    v_at := greatest(0, r.v - greatest(0, ((r.at at time zone 'America/Los_Angeles') - interval '3 hours')::date - r.drained_through));
    if v_at >= 2 then since := null;
    elsif since is null then since := r.at;
    end if;
    seen := true; pv := r.v; pd := r.drained_through;
  end loop;
  if seen and since is null and pv >= 2 then
    tb := ((pd + (pv - 1)) + time '03:00') at time zone 'America/Los_Angeles';
    if tb <= as_of then since := tb; end if;
  end if;
  return since;
end $$;

-- Today's visits in the caller's selected town: [{caretaker_id, ward_id, stinky, hungry, since, bux, food, soap}].
-- "Can afford" means holding the item, or the 1 BUX it costs. Looking after yourself (a town of one) never counts.
create function public.pn_welfare() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; wk date; visits jsonb;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid;
  if gid is null or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then return '[]'::jsonb; end if;
  select g.current_week into wk from public.groups g where g.id = gid;
  -- A town that has not rolled into this week yet is about to reset everyone.
  if wk is null or wk <> public.pn_week_start(public.pn_today()) then return '[]'::jsonb; end if;
  with a as (
    select s.caretaker_id, s.ward_id, coalesce(w.balance, 0) as bux, coalesce(w.food, 0) as food, coalesce(w.soap, 0) as soap,
      public.pn_low_since(gid, wk, s.ward_id, 'clean', now()) as clean_since,
      public.pn_low_since(gid, wk, s.ward_id, 'fed', now()) as fed_since
    from public.assignments s
    left join public.town_wallets w on w.user_id = s.caretaker_id and w.group_id = gid
    where s.group_id = gid and s.week_start = wk and s.caretaker_id <> s.ward_id
  ), b as (
    select a.*,
      coalesce(a.clean_since <= now() - interval '24 hours' and (a.soap > 0 or a.bux >= 1), false) as stinky,
      coalesce(a.fed_since <= now() - interval '24 hours' and (a.food > 0 or a.bux >= 1), false) as hungry
    from a
  )
  select coalesce(jsonb_agg(jsonb_build_object('caretaker_id', b.caretaker_id, 'ward_id', b.ward_id,
      'stinky', b.stinky, 'hungry', b.hungry,
      'since', least(case when b.stinky then b.clean_since end, case when b.hungry then b.fed_since end),
      'bux', b.bux, 'food', b.food, 'soap', b.soap) order by b.caretaker_id), '[]'::jsonb)
    into visits from b where b.stinky or b.hungry;
  return visits;
end $$;

revoke execute on function public.pn_low_since(uuid, date, uuid, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.pn_welfare() from public, anon;
grant execute on function public.pn_welfare() to authenticated;

commit;
