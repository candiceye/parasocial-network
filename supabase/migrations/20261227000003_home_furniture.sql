-- Homes have an inside. Everyone starts with a mattress on the floor, and furniture is bought with
-- BUX in the furniture shop, which the app only opens inside your own home. Each piece has one fixed
-- spot, so owning it is all there is to store. Homes are per town, like BUX.
begin;

create table public.home_furniture (
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  item text not null check (item in ('plant', 'picture', 'rug', 'lamp', 'shelf', 'bed', 'tank', 'cat')),
  bought_at timestamptz not null default now(),
  primary key (user_id, group_id, item)
);
alter table public.home_furniture enable row level security;
revoke all on public.home_furniture from public, anon, authenticated;
grant select, insert, update, delete on public.home_furniture to service_role;

-- Mirrors shared/furniture.ts. Null for anything that is not furniture.
create function public.pn_furniture_price(item text) returns int
language sql immutable set search_path = '' as $$
  select case item
    when 'plant' then 2 when 'picture' then 2 when 'rug' then 3 when 'lamp' then 3
    when 'shelf' then 4 when 'bed' then 5 when 'tank' then 6 when 'cat' then 8 end
$$;

-- Buy one piece for your home in the town you are looking at. Owning is the receipt: asking again for
-- something you already have (a retry after a lost reply) charges nothing.
create function public.buy_furniture(item text, expected_town uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; price int := public.pn_furniture_price(item); balance int;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  -- The same account lock as every other purchase.
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if price is null then raise exception 'That furniture is not for sale.'; end if;
  if gid is null or (expected_town is not null and gid is distinct from expected_town)
     or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then
    raise exception 'Refresh your current town.';
  end if;
  if (select g.current_week from public.groups g where g.id = gid) is null then raise exception 'The town has not started yet.'; end if;
  balance := public.pn_total_dollars(uid);
  if exists (select 1 from public.home_furniture f where f.user_id = uid and f.group_id = gid and f.item = buy_furniture.item) then
    return jsonb_build_object('bought', false, 'dollars', balance);
  end if;
  if balance < price then raise exception 'You need % BUX.', price; end if;
  perform public.pn_wallet_change(uid, gid, -price, 'buy_furniture');
  insert into public.home_furniture (user_id, group_id, item) values (uid, gid, buy_furniture.item);
  return jsonb_build_object('bought', true, 'dollars', balance - price);
end $$;

-- Everyone's furniture in the caller's selected town: {resident id: [items, oldest first]}.
-- Anyone in the town can look inside anyone's home.
create function public.pn_homes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid;
  if gid is null or not exists (select 1 from public.town_memberships m where m.user_id = uid and m.group_id = gid) then return '{}'::jsonb; end if;
  return coalesce((
    select jsonb_object_agg(x.user_id, x.items) from (
      select f.user_id, jsonb_agg(f.item order by f.bought_at, f.item) as items
      from public.home_furniture f
      join public.town_memberships m on m.user_id = f.user_id and m.group_id = f.group_id
      where f.group_id = gid group by f.user_id
    ) x), '{}'::jsonb);
end $$;

revoke execute on function public.pn_furniture_price(text) from public, anon, authenticated;
revoke execute on function public.buy_furniture(text, uuid), public.pn_homes() from public, anon;
grant execute on function public.buy_furniture(text, uuid), public.pn_homes() to authenticated;

commit;
