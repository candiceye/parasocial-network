-- Changing the town sign shows up in History for everyone: "Mira changed the sign to ...".
-- Recorded from the durable receipts, so a retried request never logs twice.
alter table public.town_history drop constraint town_history_kind_check;
alter table public.town_history add constraint town_history_kind_check
  check (kind in ('task', 'dirty', 'tomato', 'undo', 'care', 'sign'));

create function public.pn_history_sign() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,target_name,occurred_at)
  select new.group_id,'sign',p.id,new.request_id::text,p.display_name,p.look,new.message,now()
  from public.profiles p
  where p.id = new.user_id and new.group_id is not null and new.message is not null
  on conflict (group_id,kind,source_id,source_key) do nothing;
  return null;
end $$;

-- Markers from the sack (use_sign) and the older one-step paid sign (write_billboard).
create trigger pn_history_sign after insert on public.sign_receipts
  for each row when (new.operation = 'use') execute function public.pn_history_sign();

create function public.pn_history_billboard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,target_name,occurred_at)
  select new.group_id,'sign',p.id,new.request_id::text,p.display_name,p.look,new.message,now()
  from public.profiles p where p.id = new.user_id
  on conflict (group_id,kind,source_id,source_key) do nothing;
  return null;
end $$;
create trigger pn_history_billboard after insert on public.billboard_receipts
  for each row execute function public.pn_history_billboard();

revoke execute on function public.pn_history_sign(), public.pn_history_billboard() from public, anon, authenticated;
