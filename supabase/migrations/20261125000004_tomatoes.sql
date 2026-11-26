-- Purchases and throws are permanent receipts. A target leaving or deleting
-- their account must never refund a consumed tomato to the thrower.
create table public.tomato_receipts (
  actor_id uuid not null references auth.users on delete cascade,
  request_id text not null check (length(request_id) between 1 and 128),
  action text not null check (action in ('buy', 'throw', 'already_hit')),
  target_id uuid,
  primary key (actor_id, request_id),
  check ((action = 'buy') = (target_id is null))
);

-- A new hit replaces the last one. Deleting its washing log restores this
-- hit automatically. Undoing an older wash cannot affect a later hit.
create table public.tomato_hits (
  target_id uuid primary key references auth.users on delete cascade,
  wash_habit uuid,
  wash_day date,
  foreign key (wash_habit, wash_day) references public.habit_logs (habit_id, day)
    match full on delete set null
);
create index tomato_hits_wash on public.tomato_hits(wash_habit, wash_day) where wash_habit is not null;
alter table public.tomato_receipts enable row level security;
alter table public.tomato_hits enable row level security;
revoke all on public.tomato_receipts, public.tomato_hits from public, anon, authenticated;

create function public.pn_tomatoes(uid uuid) returns int
language sql stable set search_path = '' as $$
  select (count(*) filter (where action = 'buy') - count(*) filter (where action = 'throw'))::int
  from public.tomato_receipts where actor_id = uid
$$;

alter function public.pn_total_dollars(uuid) rename to pn_earned_dollars;
create function public.pn_total_dollars(uid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select public.pn_earned_dollars(uid) - 2 * count(*)::int
  from public.tomato_receipts where actor_id = uid and action = 'buy'
$$;

-- Lock both participants in the same order even for reciprocal throws.
-- log_habit uses the same profile lock for earnings, wash and undo.
create function public.pn_tomato_action(request_id text, target_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  town_id uuid;
  receipt public.tomato_receipts;
  outcome text;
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
    if exists (select 1 from public.tomato_hits h where h.target_id = $2 and h.wash_habit is null) then
      outcome := 'already_hit';
    else
      if public.pn_tomatoes(actor) < 1 then raise exception 'You need a tomato.'; end if;
      insert into public.tomato_hits (target_id) values ($2)
        on conflict on constraint tomato_hits_pkey do update set wash_habit = null, wash_day = null;
      outcome := 'throw';
    end if;
  end if;
  insert into public.tomato_receipts (actor_id, request_id, target_id, action)
    values (actor, $1, $2, outcome);
  return outcome <> 'already_hit';
end $$;

create function public.buy_tomato(request_id text) returns void
language sql security definer set search_path = '' as $$
  select public.pn_tomato_action(request_id, null);
$$;
create function public.throw_tomato(target_id uuid, request_id text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if target_id is null then raise exception 'Choose a target.'; end if;
  return public.pn_tomato_action(request_id, target_id);
end $$;

revoke all on function public.pn_tomato_action(text,uuid), public.pn_tomatoes(uuid),
  public.pn_total_dollars(uuid), public.buy_tomato(text), public.throw_tomato(uuid,text)
  from public, anon, authenticated;
grant execute on function public.buy_tomato(text), public.throw_tomato(uuid,text) to authenticated;

create or replace function public.log_habit(habit uuid, done boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today();
        a_ward uuid; a_start date; a_week date; balance_before int; b0 record; b1 record; changed boolean := false;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  perform p.id from public.profiles p where p.id = uid for no key update;
  if not exists (select 1 from public.habits where id = habit and user_id = uid and starts_on <= t and (ends_on is null or ends_on > t)) then
    raise exception 'That habit is not active today.';
  end if;
  select g.ward_id, g.starts_on, g.week_start into a_ward, a_start, a_week from public.assignments g
   join public.profiles p on p.id = uid and p.group_id = g.group_id
   where g.caretaker_id = uid and g.week_start = public.pn_week_start(t) and g.starts_on <= t;
  if a_ward is not null then
    balance_before := public.pn_total_dollars(uid);
    select * into b0 from public.pn_assignment_state(a_start, a_week, uid, t);
  end if;
  if done then
    insert into public.habit_logs (habit_id, user_id, day) values (habit, uid, t) on conflict do nothing;
  else
    delete from public.habit_logs where habit_id = habit and user_id = uid and day = t;
  end if;
  changed := found;
  if done and changed then
    update public.tomato_hits set wash_habit = habit, wash_day = t
      where target_id = uid and wash_habit is null;
  end if;
  if a_ward is null then
    return jsonb_build_object('changed', changed, 'ward', null);
  end if;
  select * into b1 from public.pn_assignment_state(a_start, a_week, uid, t);
  return jsonb_build_object('changed', changed, 'ward', a_ward,
    'bars_before', b0.bars, 'bars', b1.bars, 'dollars_before', balance_before, 'dollars', public.pn_total_dollars(uid));
end $$;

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
      'tomatoed', exists (select 1 from public.tomato_hits h where h.target_id = p.id and h.wash_habit is null),
      'bars', coalesce((public.pn_assignment_state(asg_w.starts_on, asg_w.week_start, asg_w.caretaker_id, t)).bars, 0),
      'dollars', public.pn_total_dollars(p.id),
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
