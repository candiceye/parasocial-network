-- A host rename and its history entry commit together. Repeating the same name is a no-op.
alter table public.town_history drop constraint town_history_kind_check;
alter table public.town_history add constraint town_history_kind_check
  check (kind in ('task', 'dirty', 'tomato', 'undo', 'care', 'sign', 'rename'));

create or replace function public.rename_town(town_id uuid, new_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); g public.groups; gid uuid;
  clean_name text := regexp_replace(new_name, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select * into g from public.groups where id = town_id for no key update;
  if not found or g.creator_id <> uid then raise exception 'Only the current town creator can rename this town.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if gid is distinct from town_id then raise exception 'Choose your current town.'; end if;
  if clean_name is null or char_length(clean_name) not between 1 and 40 then
    raise exception 'Choose a town name of 1 to 40 characters.';
  end if;
  if clean_name = g.name then return; end if;
  update public.groups set name = clean_name where id = town_id;
  insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,target_name,occurred_at)
  select town_id,'rename',uid,gen_random_uuid()::text,p.display_name,p.look,clean_name,now()
  from public.profiles p where p.id = uid;
end $$;

revoke execute on function public.rename_town(uuid, text) from public, anon;
grant execute on function public.rename_town(uuid, text) to authenticated;
