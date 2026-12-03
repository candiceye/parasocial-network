-- Increase capacity without altering purchases, receipts or existing stock.
begin;
create or replace function public.pn_require_sack_space(owner_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform id from public.profiles where id=owner_id for no key update;
  if public.pn_sack_count(owner_id) >= 30 then
    raise exception 'Your sack is full. Use an item to make room.';
  end if;
end $$;
revoke execute on function public.pn_require_sack_space(uuid) from public, anon, authenticated;
commit;
