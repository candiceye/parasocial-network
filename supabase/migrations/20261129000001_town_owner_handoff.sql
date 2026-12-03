-- A town outlives its creator. When the creator's account is deleted, or they move out
-- (leaving takes effect at the Monday rollover, or right away before Start), the town passes
-- to the resident in the lowest slot, preferring people who are staying. Without this,
-- deleting the creator's account cascaded through groups.creator_id and erased the town,
-- its ring, meters and History for everyone, and a creator who left made the town unmanageable.
-- Disband is unchanged: it clears every resident in one statement, so nobody is left to inherit.

create function public.pn_pass_town_on(gid uuid, old_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare heir uuid;
begin
  if not exists (select 1 from public.groups g where g.id = gid and g.creator_id = old_owner) then return; end if;
  select p.id into heir from public.profiles p
   where p.group_id = gid and p.id <> old_owner
   order by p.leaving, p.slot nulls last, p.created_at, p.id
   limit 1;
  if heir is not null then
    update public.groups set creator_id = heir where id = gid;
  end if;
end $$;

-- Account deletion: runs before the cascades, so the town is handed on instead of deleted.
create function public.pn_hand_on_before_account_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  for gid in select g.id from public.groups g where g.creator_id = old.id loop
    perform public.pn_pass_town_on(gid, old.id);
  end loop;
  return old;
end $$;

create trigger pn_hand_on_before_account_delete
  before delete on auth.users
  for each row execute function public.pn_hand_on_before_account_delete();

-- Moving out: when the creator's profile leaves the town, hand it on.
create function public.pn_hand_on_after_move_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.pn_pass_town_on(old.group_id, old.id);
  return null;
end $$;

create trigger pn_hand_on_after_move_out
  after update of group_id on public.profiles
  for each row when (old.group_id is not null and new.group_id is distinct from old.group_id)
  execute function public.pn_hand_on_after_move_out();

revoke execute on function public.pn_pass_town_on(uuid, uuid), public.pn_hand_on_before_account_delete(),
  public.pn_hand_on_after_move_out() from public, anon, authenticated;
