-- Only expanded towns sell new markers. Inventory already owned can still be used.
-- Match TownView's renderable members and town.ts's first expansion at slot 4.
create function public.pn_town_expanded(town_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.town_memberships m
    join public.profiles p on p.id=m.user_id
    join public.groups g on g.id=m.group_id
    where m.group_id=town_id and m.slot>=4 and p.look is not null
      and (public.pn_active_habit_count(p.id,public.pn_today())>0 or exists (
        select 1 from public.assignments a
        where a.group_id=g.id and a.caretaker_id=p.id
          and a.week_start=coalesce(g.current_week,public.pn_week_start(public.pn_today()))
      ))
  );
$$;
revoke execute on function public.pn_town_expanded(uuid) from public, anon, authenticated;

create or replace function public.buy_sign(request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; receipt public.sign_receipts; balance int; quantity int; result jsonb;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if request_id is null then raise exception 'Missing sign request ID.'; end if;
  select * into receipt from public.sign_receipts r where r.user_id=uid and r.request_id=buy_sign.request_id;
  if found then
    if receipt.operation <> 'buy' then raise exception 'Sign request ID already used.'; end if;
    return receipt.result;
  end if;
  if gid is null then raise exception 'Choose your current town.'; end if;
  if not public.pn_town_expanded(gid) then raise exception 'Markers unlock when your town expands.'; end if;
  balance := public.pn_total_dollars(uid);
  if balance < 3 then raise exception 'You need 3 BUX to buy a sign.'; end if;
  insert into public.sign_inventory as inv (user_id, quantity) values (uid, 1)
    on conflict (user_id) do update set quantity=inv.quantity+1 returning inv.quantity into quantity;
  insert into public.bux_ledger(user_id, delta, reason) values (uid,-3,'billboard');
  result := jsonb_build_object('signs',quantity,'dollars',balance-3);
  insert into public.sign_receipts values(uid,request_id,'buy',null,null,result);
  return result;
end $$;

create or replace function public.write_billboard(town_id uuid, message text, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); gid uuid; receipt public.billboard_receipts;
  body text := btrim(regexp_replace(message, '[[:space:]]+', ' ', 'g'));
  balance int; result jsonb;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  -- Same account lock as habits, undo and tomatoes: no concurrent overspending.
  select p.group_id into gid from public.profiles p where p.id = uid for no key update;
  if request_id is null then raise exception 'Missing purchase request ID.'; end if;
  select * into receipt from public.billboard_receipts r where r.user_id = uid and r.request_id = write_billboard.request_id;
  if found then
    if receipt.group_id is distinct from town_id or receipt.message is distinct from body then
      raise exception 'Purchase request ID already used.';
    end if;
    return receipt.result;
  end if;
  if gid is null or gid is distinct from town_id then raise exception 'Choose your current town.'; end if;
  if body is null or char_length(body) not between 1 and 60 or body ~ '[[:cntrl:]]' then
    raise exception 'Write a message of 1 to 60 characters.';
  end if;
  if not public.pn_town_expanded(gid) then raise exception 'Markers unlock when your town expands.'; end if;
  balance := public.pn_total_dollars(uid);
  if balance < 3 then raise exception 'You need 3 BUX.'; end if;
  -- Snapshot the writer in the same row write as the message. The upsert's
  -- row lock orders competing writers; receipt retries return before this point.
  insert into public.town_billboards(group_id, message, author_name)
    select gid, body, p.display_name from public.profiles p where p.id = uid
    on conflict (group_id) do update set message = excluded.message,
      author_name = excluded.author_name, updated_at = clock_timestamp();
  insert into public.bux_ledger(user_id, delta, reason) values (uid, -3, 'billboard');
  result := jsonb_build_object('message', body, 'dollars', balance - 3, 'group_id', gid);
  insert into public.billboard_receipts values (uid, request_id, gid, body, result);
  return result;
end $$;

revoke execute on function public.buy_sign(uuid), public.write_billboard(uuid,text,uuid) from public, anon;
grant execute on function public.buy_sign(uuid), public.write_billboard(uuid,text,uuid) to authenticated;
