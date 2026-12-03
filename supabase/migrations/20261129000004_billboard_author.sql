-- Author names are snapshots, so renames/account deletion do not rewrite a sign.
alter table public.town_billboards add column author_name text;

-- Leave existing authors unknown. Old receipts have no write timestamp and
-- History uses transaction-start now(), whereas billboard updates use wall time.
-- Neither newest History nor matching message text proves which write won;
-- repeated text, concurrent transactions and pre-History writes are ambiguous.
-- No existing message, receipt, balance, inventory or permission is changed.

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

create or replace function public.use_sign(town_id uuid, message text, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; receipt public.sign_receipts;
  body text := btrim(regexp_replace(message, '[[:space:]]+', ' ', 'g'));
  remaining int; result jsonb;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select p.group_id into gid from public.profiles p where p.id=uid for no key update;
  if request_id is null then raise exception 'Missing sign request ID.'; end if;
  select * into receipt from public.sign_receipts r where r.user_id=uid and r.request_id=use_sign.request_id;
  if found then
    if receipt.operation <> 'use' or receipt.group_id is distinct from town_id or receipt.message is distinct from body then
      raise exception 'Sign request ID already used.';
    end if;
    return receipt.result;
  end if;
  if gid is null or gid is distinct from town_id then raise exception 'Choose your current town.'; end if;
  if body is null or char_length(body) not between 1 and 60 or body ~ '[[:cntrl:]]' then
    raise exception 'Write a message of 1 to 60 characters.';
  end if;
  update public.sign_inventory set quantity=quantity-1 where user_id=uid and quantity>0 returning quantity into remaining;
  if not found then raise exception 'Your sack has no signs. Get one in the shop.'; end if;
  -- Snapshot the writer in the same row write as the message. The upsert's
  -- row lock orders competing writers; receipt retries return before this point.
  insert into public.town_billboards(group_id, message, author_name)
    select gid, body, p.display_name from public.profiles p where p.id = uid
    on conflict (group_id) do update set message = excluded.message,
      author_name = excluded.author_name, updated_at = clock_timestamp();
  result := jsonb_build_object('signs',remaining,'message',body,'group_id',gid);
  insert into public.sign_receipts values(uid,request_id,'use',gid,body,result);
  return result;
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
      'tomatoed', coalesce(case when st.ward_id is not null then st.splatted end, false),
      'clean', case when st.ward_id is not null then greatest(0, st.clean - public.pn_drain_count(st.drained_through, st.week_start, t)) end,
      'fed', case when st.ward_id is not null then greatest(0, st.fed - public.pn_drain_count(st.drained_through, st.week_start, t)) end,
      'dollars', case when p.id = uid then public.pn_total_dollars(p.id) else null end,
      'habit_names', (select coalesce(jsonb_agg(h.name order by h.position, h.id), '[]'::jsonb)
        from public.habits h where h.user_id = p.id and h.starts_on <= t
          and (h.ends_on is null or h.ends_on > t)),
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
    left join public.ward_state st on st.group_id = p.group_id and st.week_start = ring_week and st.ward_id = p.id
    where p.group_id = me.group_id and me.group_id is not null
  ) s;

  return jsonb_build_object(
    'today', t, 'week_start', ws,
    'me', jsonb_build_object('id', me.id, 'name', me.display_name, 'pronouns', me.pronouns, 'look', me.look,
                             'food', coalesce((select quantity from public.care_inventory where user_id=uid and item='food'),0),
                             'soap', coalesce((select quantity from public.care_inventory where user_id=uid and item='soap'),0),
                             'signs', coalesce((select quantity from public.sign_inventory where user_id=uid),0),
                             'tomatoes', public.pn_tomatoes(uid), 'group_id', me.group_id, 'leaving', me.leaving, 'reveal_seen_week', me.reveal_seen_week),
    'group', case when g.id is null then null else jsonb_build_object(
      'id', g.id, 'name', g.name, 'invite_code', g.invite_code, 'creator_id', g.creator_id,
      'billboard', (select b.message from public.town_billboards b where b.group_id = g.id),
      'billboard_by', (select b.author_name from public.town_billboards b where b.group_id = g.id),
      'started_on', g.started_on, 'current_week', g.current_week,
      'needs_rollover', (g.current_week is not null and g.current_week < ws)) end,
    'members', members,
    'last_ring', (select coalesce(jsonb_agg(jsonb_build_object('caretaker_id', caretaker_id, 'ward_id', ward_id)), '[]'::jsonb)
                  from public.assignments where group_id = me.group_id and week_start = ring_week - 7)
  );
end $$;
