-- Exact BUX balances are private. Other town members retain their habit names,
-- daily counts, meters and History events, but receive null instead of a balance.
-- Additive replacement of pn_town; earnings, purchases and undo stay unchanged.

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
      'dollars', case when p.id = uid then public.pn_total_dollars(p.id) else null end,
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

-- Keep the internal accounting paths inaccessible through direct client RPCs.
-- SECURITY DEFINER game RPCs still call these as their owner.
revoke execute on function public.pn_total_dollars(uuid), public.pn_earned_dollars(uuid),
  public.pn_tomatoes(uuid), public.pn_tomato_action(text, uuid) from public, anon, authenticated;
revoke all on public.bux_ledger, public.tomato_receipts, public.undo_receipts from public, anon, authenticated;
revoke execute on function public.pn_town() from public, anon;
grant execute on function public.pn_town() to authenticated;
