-- Parasocial Network v1 core schema.
-- Game day: 3:00am to 2:59am America/Los_Angeles. Week: Monday to Sunday.
-- Privacy: habit names are readable only by their owner. Everything friends
-- see goes through pn_town(), which returns counts, never names.

create extension if not exists pg_cron;
create extension if not exists pg_net;

------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  creator_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique default encode(extensions.gen_random_bytes(8), 'hex'),
  started_on date,       -- game day the first (short) week began
  current_week date,     -- Monday of the active week, null before Start
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 24),
  pronouns text check (pronouns in ('he', 'she', 'they')),
  look jsonb,
  group_id uuid references public.groups(id) on delete set null,
  slot int check (slot between 0 and 11),
  leaving boolean not null default false,
  reveal_seen_week date,
  created_at timestamptz not null default now(),
  unique (group_id, slot)
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  starts_on date not null,
  ends_on date,          -- exclusive; null = still active
  position int not null default 0,
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on > starts_on)
);
create index habits_user_idx on public.habits(user_id);

create table public.habit_logs (
  habit_id uuid not null references public.habits(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (habit_id, day)
);
create index habit_logs_user_day_idx on public.habit_logs(user_id, day);

create table public.assignments (
  group_id uuid not null references public.groups(id) on delete cascade,
  week_start date not null,   -- Monday
  starts_on date not null,    -- first counted day (the Start day for a group's first week)
  caretaker_id uuid not null references auth.users(id) on delete cascade,
  ward_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, week_start, caretaker_id),
  unique (group_id, week_start, ward_id)
);
create index assignments_caretaker_idx on public.assignments(caretaker_id);

create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions(user_id);

-- Server-only dedupe log for pushes. RLS on with no policies.
create table public.notification_log (
  key text primary key,
  sent_at timestamptz not null default now()
);

alter table public.groups enable row level security;
alter table public.profiles enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.assignments enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;

------------------------------------------------------------------------------
-- Time helpers
------------------------------------------------------------------------------
create or replace function public.pn_today() returns date
language sql stable set search_path = public as $$
  select ((now() at time zone 'America/Los_Angeles') - interval '3 hours')::date
$$;

create or replace function public.pn_week_start(d date) returns date
language sql immutable set search_path = public as $$
  select d - (extract(isodow from d)::int - 1)
$$;

------------------------------------------------------------------------------
-- Game rules (pure). Mirrors shared/bars.ts simulate().
------------------------------------------------------------------------------
create or replace function public.pn_sim(counts int[], completed int, out bars int, out dollars int)
language plpgsql immutable set search_path = public as $$
declare k int; clr int;
begin
  bars := 0; dollars := 0;
  for i in 1 .. coalesce(array_length(counts, 1), 0) loop
    k := coalesce(counts[i], 0);
    clr := least(bars, k);
    bars := bars - clr;
    dollars := dollars + k - clr;
    if i <= completed and k = 0 then bars := least(3, bars + 1); end if;
  end loop;
end $$;

-- Habits logged per day by one person over an inclusive date range.
create or replace function public.pn_counts(uid uuid, d0 date, d1 date) returns int[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(coalesce(l.c, 0)::int order by g.d), '{}')
  from generate_series(d0, d1, interval '1 day') as g(d)
  left join (
    select day, count(*) c from public.habit_logs
    where user_id = uid and day between d0 and d1 group by day
  ) l on l.day = g.d::date
  where d1 >= d0
$$;

-- Bars on the ward and dollars earned by the caretaker for one assignment, as of a game day.
create or replace function public.pn_assignment_state(
  a_starts_on date, a_week_start date, a_caretaker uuid, as_of date,
  out bars int, out dollars int)
language plpgsql stable security definer set search_path = public as $$
declare last_day date := least(as_of, a_week_start + 6);
        done_days int;
begin
  bars := 0; dollars := 0;
  if last_day < a_starts_on then return; end if;
  done_days := greatest(0, least(as_of - 1, a_week_start + 6) - a_starts_on + 1);
  select s.bars, s.dollars into bars, dollars
  from public.pn_sim(public.pn_counts(a_caretaker, a_starts_on, last_day), done_days) s;
end $$;

create or replace function public.pn_total_dollars(uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum((public.pn_assignment_state(a.starts_on, a.week_start, a.caretaker_id, public.pn_today())).dollars), 0)::int
  from public.assignments a where a.caretaker_id = uid
$$;

create or replace function public.pn_active_habit_count(uid uuid, d date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.habits
  where user_id = uid and starts_on <= d and (ends_on is null or ends_on > d)
$$;

create or replace function public.pn_my_group() returns uuid
language sql stable security definer set search_path = public as $$
  select group_id from public.profiles where id = auth.uid()
$$;

------------------------------------------------------------------------------
-- RLS policies
------------------------------------------------------------------------------
create policy "members read their group" on public.groups
  for select to authenticated using (id = public.pn_my_group());

create policy "read self and groupmates" on public.profiles
  for select to authenticated using (id = auth.uid() or (group_id is not null and group_id = public.pn_my_group()));
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "read own habits" on public.habits
  for select to authenticated using (user_id = auth.uid());

create policy "read own logs" on public.habit_logs
  for select to authenticated using (user_id = auth.uid());

create policy "members read their group's ring" on public.assignments
  for select to authenticated using (group_id = public.pn_my_group());

create policy "read own push subscriptions" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy "delete own push subscriptions" on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

-- Clients may only change these profile columns directly. Group and slot move via RPCs.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name, pronouns, look, reveal_seen_week) on public.profiles to authenticated;
revoke insert, update, delete on public.groups, public.habits, public.habit_logs, public.assignments from anon, authenticated;
revoke insert, update on public.push_subscriptions from anon, authenticated;
revoke all on public.notification_log from anon, authenticated;
revoke all on public.groups, public.profiles, public.habits, public.habit_logs, public.assignments, public.push_subscriptions from anon;

------------------------------------------------------------------------------
-- New users: profile + join the invited group atomically.
-- The /api/signup route checks the invite (or creator email) before creating the user.
------------------------------------------------------------------------------
create or replace function public.pn_join_locked(uid uuid, gid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare free_slot int; n int;
begin
  perform 1 from public.groups where id = gid for update;
  select count(*) into n from public.profiles where group_id = gid;
  if n >= 12 then raise exception 'This group is full (12 people).'; end if;
  select s into free_slot from generate_series(0, 11) s
   where s not in (select slot from public.profiles where group_id = gid and slot is not null)
   order by s limit 1;
  update public.profiles set group_id = gid, slot = free_slot, leaving = false where id = uid;
end $$;

create or replace function public.pn_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
        gid uuid;
        pr text := nullif(meta->>'pronouns', '');
begin
  insert into public.profiles (id, display_name, pronouns)
  values (new.id, left(coalesce(nullif(btrim(meta->>'display_name'), ''), split_part(new.email, '@', 1)), 24),
          case when pr in ('he', 'she', 'they') then pr end);
  if coalesce(meta->>'invite_code', '') <> '' then
    select id into gid from public.groups where invite_code = meta->>'invite_code';
    if gid is null then raise exception 'That invite link is not valid.'; end if;
    perform public.pn_join_locked(new.id, gid);
  end if;
  return new;
end $$;

create trigger pn_on_auth_user_created
  after insert on auth.users
  for each row execute function public.pn_handle_new_user();

------------------------------------------------------------------------------
-- Client RPCs (security definer, act only on auth.uid())
------------------------------------------------------------------------------

-- Onboarding: set the first 1 to 3 habits (replaces ones made today, before any history exists).
create or replace function public.set_initial_habits(names text[]) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); clean text[];
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select coalesce(array_agg(btrim(x)), '{}') into clean from unnest(names) x where btrim(x) <> '';
  if array_length(clean, 1) is null or array_length(clean, 1) > 3 then raise exception 'Pick 1 to 3 habits.'; end if;
  if exists (select 1 from public.habits where user_id = uid and starts_on < t) then
    raise exception 'You already have habits. Change them in the Sunday review.';
  end if;
  delete from public.habits where user_id = uid;
  insert into public.habits (user_id, name, starts_on, position)
  select uid, left(n, 40), t, ord - 1 from unnest(clean) with ordinality as u(n, ord);
end $$;

-- Sunday review. items: [{"id": uuid, "action": "keep"|"change"|"drop", "name"?: text}, {"action": "add", "name": text}]
-- Applies next Monday. Running it again replaces the earlier review.
create or replace function public.submit_review(items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today(); nm date; it jsonb; act text; hid uuid; nme text; pos int := 0; kept int := 0;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  nm := public.pn_week_start(t) + 7;
  -- undo any earlier review for the same Monday
  delete from public.habits where user_id = uid and starts_on = nm;
  update public.habits set ends_on = null where user_id = uid and ends_on = nm;
  for it in select * from jsonb_array_elements(items) loop
    act := it->>'action'; nme := left(btrim(coalesce(it->>'name', '')), 40);
    if act = 'add' then
      if nme = '' then raise exception 'New habits need a name.'; end if;
      insert into public.habits (user_id, name, starts_on, position) values (uid, nme, nm, pos);
      pos := pos + 1; kept := kept + 1;
      continue;
    end if;
    hid := (it->>'id')::uuid;
    if not exists (select 1 from public.habits where id = hid and user_id = uid and starts_on <= t and (ends_on is null or ends_on > t)) then
      raise exception 'Unknown habit.';
    end if;
    if act = 'keep' then
      update public.habits set position = pos where id = hid; pos := pos + 1; kept := kept + 1;
    elsif act = 'drop' then
      update public.habits set ends_on = nm where id = hid;
    elsif act = 'change' then
      if nme = '' then raise exception 'Changed habits need a name.'; end if;
      update public.habits set ends_on = nm where id = hid;
      insert into public.habits (user_id, name, starts_on, position) values (uid, nme, nm, pos);
      pos := pos + 1; kept := kept + 1;
    else
      raise exception 'Unknown action %', act;
    end if;
  end loop;
  if kept < 1 or kept > 3 then raise exception 'Keep 1 to 3 habits for next week.'; end if;
end $$;

-- Check off (done = true) or undo (done = false) a habit for today's game day.
-- Returns the effect on your ward so the app can react.
create or replace function public.log_habit(habit uuid, done boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t date := public.pn_today();
        a_ward uuid; a_start date; a_week date; b0 record; b1 record; changed boolean := false;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if not exists (select 1 from public.habits where id = habit and user_id = uid and starts_on <= t and (ends_on is null or ends_on > t)) then
    raise exception 'That habit is not active today.';
  end if;
  select g.ward_id, g.starts_on, g.week_start into a_ward, a_start, a_week from public.assignments g
   join public.profiles p on p.id = uid and p.group_id = g.group_id
   where g.caretaker_id = uid and g.week_start = public.pn_week_start(t) and g.starts_on <= t;
  if a_ward is not null then select * into b0 from public.pn_assignment_state(a_start, a_week, uid, t); end if;
  if done then
    insert into public.habit_logs (habit_id, user_id, day) values (habit, uid, t) on conflict do nothing;
  else
    delete from public.habit_logs where habit_id = habit and user_id = uid and day = t;
  end if;
  changed := found;
  if a_ward is null then
    return jsonb_build_object('changed', changed, 'ward', null);
  end if;
  select * into b1 from public.pn_assignment_state(a_start, a_week, uid, t);
  return jsonb_build_object('changed', changed, 'ward', a_ward,
    'bars_before', b0.bars, 'bars', b1.bars, 'dollars_before', b0.dollars, 'dollars', b1.dollars);
end $$;

create or replace function public.create_group(group_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if (select group_id from public.profiles where id = uid) is not null then raise exception 'You are already in a group.'; end if;
  insert into public.groups (name, creator_id) values (left(btrim(group_name), 40), uid) returning id into gid;
  perform public.pn_join_locked(uid, gid);
  return gid;
end $$;

-- For someone who already has an account but no group.
create or replace function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if (select group_id from public.profiles where id = uid) is not null then raise exception 'You are already in a group.'; end if;
  select id into gid from public.groups where invite_code = code;
  if gid is null then raise exception 'That invite link is not valid.'; end if;
  perform public.pn_join_locked(uid, gid);
  return gid;
end $$;

-- Before Start: leave right away. After Start: takes effect at Monday rollover.
create or replace function public.set_leaving(want boolean) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); g record;
begin
  select gr.* into g from public.groups gr join public.profiles p on p.group_id = gr.id where p.id = uid;
  if not found then return; end if;
  if g.current_week is null and want then
    update public.profiles set group_id = null, slot = null, leaving = false where id = uid;
  else
    update public.profiles set leaving = want where id = uid;
  end if;
end $$;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, user_agent)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    user_agent = excluded.user_agent, created_at = now();
end $$;

-- Everything the town screen needs. Counts only, never habit names.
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
                             'group_id', me.group_id, 'leaving', me.leaving, 'reveal_seen_week', me.reveal_seen_week),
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
-- Server-only functions (service role): weekly ring and notification targets.
------------------------------------------------------------------------------

-- Who goes into the ring for week ws, and last week's pairs to avoid.
create or replace function public.pn_ring_input(gid uuid, ws date) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'members', (select coalesce(jsonb_agg(p.id order by p.slot), '[]'::jsonb) from public.profiles p
                where p.group_id = gid and not p.leaving and p.look is not null
                  and public.pn_active_habit_count(p.id, greatest(ws, public.pn_today())) > 0),
    'last', (select coalesce(jsonb_agg(jsonb_build_object('caretaker', caretaker_id, 'ward', ward_id)), '[]'::jsonb)
             from public.assignments where group_id = gid
               and week_start = (select max(week_start) from public.assignments where group_id = gid and week_start < ws)))
$$;

-- Start a week: validate the ring, remove leavers, write assignments. Idempotent per week.
create or replace function public.pn_apply_week(gid uuid, ws date, first_day date, pairs jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare g record; expected uuid[]; cs uuid[]; wds uuid[];
begin
  select * into g from public.groups where id = gid for update;
  if not found then raise exception 'No such group'; end if;
  if g.current_week is not null and g.current_week >= ws then return false; end if;
  if extract(isodow from ws) <> 1 then raise exception 'Week must start on a Monday'; end if;
  update public.profiles set group_id = null, slot = null, leaving = false where group_id = gid and leaving;
  select coalesce(array_agg(x::uuid order by x), '{}') into expected
    from jsonb_array_elements_text(public.pn_ring_input(gid, ws)->'members') x;
  select coalesce(array_agg((p->>'caretaker')::uuid order by p->>'caretaker'), '{}'),
         coalesce(array_agg((p->>'ward')::uuid order by p->>'ward'), '{}')
    into cs, wds from jsonb_array_elements(pairs) p;
  if cs <> expected or wds <> expected then raise exception 'Ring does not match the current members'; end if;
  insert into public.assignments (group_id, week_start, starts_on, caretaker_id, ward_id)
  select gid, ws, first_day, (p->>'caretaker')::uuid, (p->>'ward')::uuid from jsonb_array_elements(pairs) p;
  update public.groups set current_week = ws, started_on = coalesce(started_on, first_day) where id = gid;
  return true;
end $$;

-- Bars added when the previous game day ended (boundary at the start of day d).
create or replace function public.pn_bar_events(d date)
returns table (group_id uuid, ward_id uuid, caretaker_id uuid, level int)
language plpgsql stable security definer set search_path = public as $$
declare a record; c int[]; n int; before int;
begin
  if extract(isodow from d) = 1 then return; end if;  -- Monday: bars reset, nothing added
  for a in select * from public.assignments x where x.week_start = public.pn_week_start(d) and x.starts_on <= d - 1 loop
    c := public.pn_counts(a.caretaker_id, a.starts_on, d - 1);
    n := array_length(c, 1);
    if n is null or c[n] <> 0 then continue; end if;
    before := (public.pn_sim(c, n - 1)).bars;
    if before < 3 then
      group_id := a.group_id; ward_id := a.ward_id; caretaker_id := a.caretaker_id; level := before + 1;
      return next;
    end if;
  end loop;
end $$;

-- Caretakers in this week's ring who have not logged anything on day d.
create or replace function public.pn_nudge_targets(d date)
returns table (user_id uuid, ward_id uuid)
language sql stable security definer set search_path = public as $$
  select a.caretaker_id, a.ward_id from public.assignments a
  join public.groups g on g.id = a.group_id and g.current_week = a.week_start
  where a.week_start = public.pn_week_start(d) and a.starts_on <= d
    and not exists (select 1 from public.habit_logs l where l.user_id = a.caretaker_id and l.day = d)
$$;

-- Lock down: only the service role may call server-only functions.
revoke execute on function public.pn_ring_input(uuid, date), public.pn_apply_week(uuid, date, date, jsonb),
  public.pn_bar_events(date), public.pn_nudge_targets(date), public.pn_join_locked(uuid, uuid),
  public.pn_handle_new_user(), public.pn_counts(uuid, date, date), public.pn_assignment_state(date, date, uuid, date),
  public.pn_total_dollars(uuid), public.pn_active_habit_count(uuid, date)
  from public, anon, authenticated;
grant execute on function public.pn_ring_input(uuid, date), public.pn_apply_week(uuid, date, date, jsonb),
  public.pn_bar_events(date), public.pn_nudge_targets(date) to service_role;
revoke execute on function public.set_initial_habits(text[]), public.submit_review(jsonb), public.log_habit(uuid, boolean),
  public.create_group(text), public.join_group(text), public.set_leaving(boolean),
  public.save_push_subscription(text, text, text, text), public.pn_town() from public, anon;
grant execute on function public.set_initial_habits(text[]), public.submit_review(jsonb), public.log_habit(uuid, boolean),
  public.create_group(text), public.join_group(text), public.set_leaving(boolean),
  public.save_push_subscription(text, text, text, text), public.pn_town() to authenticated;
