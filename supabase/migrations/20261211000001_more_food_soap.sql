-- Food and Soap sold out too fast: the daily shelf is now 2 per member instead of members + 2.
create or replace function public.pn_shop_limit(gid uuid, item text) returns int
language sql stable security definer set search_path = '' as $$
  select case item when 'food' then n * 2 when 'soap' then n * 2 when 'tomato' then ceil(n / 2.0)::int
    when 'marker' then ceil(n / 2.0)::int when 'staff' then 2 end
  from (select count(*)::int as n from public.town_memberships m where m.group_id = gid) c
$$;
