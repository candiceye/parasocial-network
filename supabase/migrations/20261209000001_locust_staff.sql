-- The shop now has a daily stock per town, and sells a new item: the locust staff.
--
-- Stock, for a town of N people, restocked at 3am: Food N+2, Soap N+2, Tomatoes N/2 rounded up,
-- Markers N/2 rounded up, Locust staffs 2. Everyone in the town buys from the same shelf.
--
-- Locust staff: 5 BUX, kept in the sack, one use. A swarm hits one whole block of the town
-- (west = the left street, odd home slots; east = the top street, even home slots).
-- Everyone living there loses 2 Fed and 1 Clean at once. One swarm per town per game day.
-- Until 3am the lost points do not count against the caretaker in the ranking, like a tomato splat.
begin;

-- ---------- daily stock ----------
create table public.shop_sales (
  group_id uuid not null references public.groups(id) on delete cascade,
  day date not null,
  item text not null check (item in ('food', 'soap', 'tomato', 'marker', 'staff')),
  sold int not null default 0 check (sold >= 0),
  primary key (group_id, day, item)
);
alter table public.shop_sales enable row level security;
revoke all on public.shop_sales from anon, authenticated;

create function public.pn_shop_limit(gid uuid, item text) returns int
language sql stable security definer set search_path = '' as $$
  select case item when 'food' then n + 2 when 'soap' then n + 2 when 'tomato' then ceil(n / 2.0)::int
    when 'marker' then ceil(n / 2.0)::int when 'staff' then 2 end
  from (select count(*)::int as n from public.town_memberships m where m.group_id = gid) c
$$;
revoke execute on function public.pn_shop_limit(uuid, text) from public, anon, authenticated;

-- Take one off the shelf, or refuse the whole purchase when the shelf is empty.
create function public.pn_shop_take(gid uuid, what text) returns void
language plpgsql security definer set search_path = '' as $$
declare now_sold int;
begin
  insert into public.shop_sales as s (group_id, day, item, sold) values (gid, public.pn_today(), what, 1)
    on conflict (group_id, day, item) do update set sold = s.sold + 1 returning s.sold into now_sold;
  if now_sold > public.pn_shop_limit(gid, what) then
    raise exception 'Sold out for today. The shop restocks at 3am.';
  end if;
end $$;
revoke execute on function public.pn_shop_take(uuid, text) from public, anon, authenticated;

-- Every purchase of Food, Soap, a Tomato or a Marker passes through the wallet as BUX out and one item in.
-- Counting it here covers every way of buying without rewriting each one.
create function public.pn_shop_stock_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.group_id is not null and new.delta < 0 then
    if new.food > 0 then perform public.pn_shop_take(new.group_id, 'food'); end if;
    if new.soap > 0 then perform public.pn_shop_take(new.group_id, 'soap'); end if;
    if new.tomatoes > 0 then perform public.pn_shop_take(new.group_id, 'tomato'); end if;
    if new.signs > 0 then perform public.pn_shop_take(new.group_id, 'marker'); end if;
  end if;
  return new;
end $$;
create trigger pn_shop_stock before insert on public.town_wallet_events
  for each row execute function public.pn_shop_stock_event();

-- ---------- locust staff ----------
create table public.staff_inventory (
  user_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  quantity int not null default 0 check (quantity >= 0),
  primary key (user_id, group_id)
);
alter table public.staff_inventory enable row level security;
revoke all on public.staff_inventory from anon, authenticated;

create table public.locust_receipts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  request_id uuid not null,
  result jsonb not null,
  primary key (user_id, request_id)
);
alter table public.locust_receipts enable row level security;
revoke all on public.locust_receipts from anon, authenticated;

-- A staff takes a sack slot like any other item.
create or replace function public.pn_sack_count(owner_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$
 select coalesce((select w.food::bigint+w.soap+w.tomatoes+w.signs
   + coalesce((select i.quantity from public.staff_inventory i where i.user_id=w.user_id and i.group_id=w.group_id),0)
 from public.town_wallets w join public.profiles p on p.id=w.user_id and p.group_id=w.group_id where w.user_id=owner_id),0)
$$;

create function public.buy_locust_staff(request_id uuid, expected_town uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; receipt public.locust_receipts; balance int; quantity int; result jsonb;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if request_id is null then raise exception 'Missing request ID.'; end if;
  select * into receipt from public.locust_receipts r where r.user_id = uid and r.request_id = buy_locust_staff.request_id;
  if found then return receipt.result; end if;
  if gid is null or (expected_town is not null and gid is distinct from expected_town) then raise exception 'Refresh your current town.'; end if;
  if (select g.current_week from public.groups g where g.id = gid) is null then raise exception 'The town has not started yet.'; end if;
  perform public.pn_require_sack_space(uid);
  balance := public.pn_total_dollars(uid);
  if balance < 5 then raise exception 'You need 5 BUX.'; end if;
  perform public.pn_shop_take(gid, 'staff');
  perform public.pn_wallet_change(uid, gid, -5, 'buy_staff');
  insert into public.staff_inventory as i (user_id, group_id, quantity) values (uid, gid, 1)
    on conflict (user_id, group_id) do update set quantity = i.quantity + 1 returning i.quantity into quantity;
  result := jsonb_build_object('staffs', quantity, 'dollars', balance - 5);
  insert into public.locust_receipts values (uid, request_id, result);
  return result;
end $$;
revoke execute on function public.buy_locust_staff(uuid, uuid) from public, anon;
grant execute on function public.buy_locust_staff(uuid, uuid) to authenticated;

create table public.locust_swarms (
  group_id uuid not null references public.groups(id) on delete cascade,
  day date not null,
  block text not null check (block in ('west', 'east')),
  actor_id uuid references public.profiles(id) on delete set null,
  request_id uuid not null,
  -- [{id, fed, clean}]: who was hit and how many points each really lost.
  victims jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (group_id, day)
);
alter table public.locust_swarms enable row level security;
create policy locust_swarms_read on public.locust_swarms for select to authenticated using (public.pn_is_town_member(group_id));
revoke all on public.locust_swarms from anon, authenticated;
grant select on public.locust_swarms to authenticated;

alter table public.town_history drop constraint town_history_kind_check;
alter table public.town_history add constraint town_history_kind_check
  check (kind = any (array['task', 'dirty', 'tomato', 'undo', 'care', 'sign', 'rename', 'locust']));

create function public.use_locust_staff(block text, request_id uuid, expected_town uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); t date := public.pn_today(); gid uuid; wk date; old public.locust_swarms;
  v record; s public.ward_state; hits jsonb := '[]'::jsonb; lost_fed int; lost_clean int; pname text; plook jsonb; struck timestamptz;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if block is null or block not in ('west', 'east') then raise exception 'Pick the West block or the East block.'; end if;
  if request_id is null then raise exception 'Missing request ID.'; end if;
  select p.group_id, p.display_name, p.look into gid, pname, plook from public.profiles p where p.id = uid for no key update;
  if gid is null or (expected_town is not null and gid is distinct from expected_town) then raise exception 'Refresh your current town.'; end if;
  -- One town at a time, so two people cannot both send a swarm on the same day.
  select g.current_week into wk from public.groups g where g.id = gid for update;
  select * into old from public.locust_swarms l where l.group_id = gid and l.day = t;
  if found then
    if old.actor_id = uid and old.request_id = use_locust_staff.request_id then
      return jsonb_build_object('changed', false, 'block', old.block, 'day', old.day, 'hit', jsonb_array_length(old.victims),
        'staffs', coalesce((select i.quantity from public.staff_inventory i where i.user_id = uid and i.group_id = gid), 0));
    end if;
    raise exception 'A swarm already hit this town today. Try again tomorrow.';
  end if;
  if wk is null then raise exception 'The town has not started yet.'; end if;
  if coalesce((select i.quantity from public.staff_inventory i where i.user_id = uid and i.group_id = gid), 0) < 1 then
    raise exception 'You need a locust staff. Get one in the shop.';
  end if;

  -- Bring everyone on the block up to date first, so the night's drain is never blamed on the swarm.
  for v in
    select w.ward_id from public.ward_state w
      join public.town_memberships m on m.group_id = w.group_id and m.user_id = w.ward_id
     where w.group_id = gid and w.week_start = wk and (m.slot % 2) = case when block = 'east' then 0 else 1 end
     order by w.ward_id
  loop
    perform public.pn_catch_up(gid, wk, v.ward_id, t);
  end loop;
  struck := clock_timestamp();
  for v in
    select w.ward_id from public.ward_state w
      join public.town_memberships m on m.group_id = w.group_id and m.user_id = w.ward_id
     where w.group_id = gid and w.week_start = wk and (m.slot % 2) = case when block = 'east' then 0 else 1 end
     order by w.ward_id
  loop
    select * into s from public.ward_state w where w.group_id = gid and w.week_start = wk and w.ward_id = v.ward_id for update;
    lost_fed := least(2, s.fed); lost_clean := least(1, s.clean);
    if lost_fed > 0 or lost_clean > 0 then
      update public.ward_state w set fed = s.fed - lost_fed, clean = s.clean - lost_clean
       where w.group_id = gid and w.week_start = wk and w.ward_id = v.ward_id;
    end if;
    hits := hits || jsonb_build_object('id', v.ward_id, 'fed', lost_fed, 'clean', lost_clean);
  end loop;
  if jsonb_array_length(hits) = 0 then raise exception 'Nobody lives on that block right now.'; end if;

  update public.staff_inventory i set quantity = i.quantity - 1 where i.user_id = uid and i.group_id = gid;
  perform public.pn_wallet_change(uid, gid, 0, 'use_staff');
  insert into public.locust_swarms (group_id, day, block, actor_id, request_id, victims, created_at)
    values (gid, t, block, uid, request_id, hits, struck);
  insert into public.town_history (group_id, kind, source_id, source_key, actor_name, actor_look, target_name, occurred_at)
    values (gid, 'locust', uid, t::text, pname, plook, case when block = 'east' then 'East block' else 'West block' end, now());
  return jsonb_build_object('changed', true, 'block', block, 'day', t, 'hit', jsonb_array_length(hits),
    'staffs', (select i.quantity from public.staff_inventory i where i.user_id = uid and i.group_id = gid));
end $$;
revoke execute on function public.use_locust_staff(text, uuid, uuid) from public, anon;
grant execute on function public.use_locust_staff(text, uuid, uuid) to authenticated;


-- What the shop screen and the town need: today's shelf, my staffs, and today's swarm if there was one.
create function public.pn_shop() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; t date := public.pn_today();
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid;
  if gid is null then return null; end if;
  return jsonb_build_object(
    'day', t,
    'stock', (select jsonb_object_agg(x.item, jsonb_build_object('total', public.pn_shop_limit(gid, x.item),
        'left', greatest(0, public.pn_shop_limit(gid, x.item) - coalesce((select s.sold from public.shop_sales s where s.group_id = gid and s.day = t and s.item = x.item), 0))))
      from unnest(array['food', 'soap', 'tomato', 'marker', 'staff']) as x(item)),
    'staffs', coalesce((select i.quantity from public.staff_inventory i where i.user_id = uid and i.group_id = gid), 0),
    'swarm', (select jsonb_build_object('block', l.block, 'by_me', l.actor_id = uid,
        'actor_name', (select p.display_name from public.profiles p where p.id = l.actor_id),
        'victims', (select coalesce(jsonb_agg(v->>'id'), '[]'::jsonb) from jsonb_array_elements(l.victims) v))
      from public.locust_swarms l where l.group_id = gid and l.day = t));
end $$;
revoke execute on function public.pn_shop() from public, anon;
grant execute on function public.pn_shop() to authenticated;

CREATE OR REPLACE FUNCTION public.pn_week_scores(gid uuid, wk date, until timestamp with time zone)
 RETURNS TABLE(caretaker_id uuid, ward_id uuid, fine_seconds double precision, level_seconds double precision, total_seconds double precision)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a record; r record; c int; f int; ce int; fe int; hit jsonb; dt date; b timestamptz; cur timestamptz; seg_end timestamptz; span double precision;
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
        fe := f;
        -- Locusts are not the caretaker's fault either: until 3am the points they ate still count.
        select v into hit from public.locust_swarms s, jsonb_array_elements(s.victims) v
         where s.group_id = gid and (v->>'id')::uuid = a.ward_id and cur >= s.created_at
           and cur < ((s.day + 1) + time '03:00') at time zone 'America/Los_Angeles' limit 1;
        if hit is not null then
          ce := least(3, ce + (hit->>'clean')::int); fe := least(3, f + (hit->>'fed')::int);
        end if;
        total_seconds := total_seconds + span;
        level_seconds := level_seconds + span * (ce + fe);
        if ce >= 2 and fe >= 2 then fine_seconds := fine_seconds + span; end if;
        exit when b >= seg_end;
        c := greatest(0, c - 1); f := greatest(0, f - 1); cur := b;
      end loop;
    end loop;
    return next;
  end loop;
end $function$;

commit;
