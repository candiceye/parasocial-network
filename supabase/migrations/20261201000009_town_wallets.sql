-- Town-local money and Sack stock. Habits/logs remain account-wide.
-- Run atomically. Existing global assets are assigned once, never duplicated.
-- Optional migration-only JSON user->town overrides may be supplied with
-- SET LOCAL pn.wallet_backfill_overrides = '{"user-uuid":"town-uuid"}';
begin;
lock table public.profiles, public.town_memberships in share row exclusive mode;

create table public.town_wallets (
 user_id uuid not null references auth.users on delete cascade,
 group_id uuid not null references public.groups on delete cascade,
 balance int not null default 0,
 food int not null default 0 check(food>=0),
 soap int not null default 0 check(soap>=0),
 tomatoes int not null default 0 check(tomatoes>=0),
 signs int not null default 0 check(signs>=0),
 primary key(user_id,group_id)
);
-- A signup may earn its first check-in before it has a town. This balance
-- transfers only to its first town, never to every subsequently joined town.
create table public.unassigned_wallets (
 user_id uuid primary key references auth.users on delete cascade,
 balance int not null default 0,
 food int not null default 0 check(food>=0),
 soap int not null default 0 check(soap>=0),
 tomatoes int not null default 0 check(tomatoes>=0),
 signs int not null default 0 check(signs>=0)
);
create table public.town_wallet_backfill (
 user_id uuid primary key references auth.users on delete cascade,
 destination_group_id uuid,
 balance int not null, food int not null, soap int not null,
 tomatoes int not null, signs int not null,
 captured_at timestamptz not null default now()
);
create table public.town_wallet_events (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users on delete cascade,
 group_id uuid,
 delta int not null default 0,
 food int not null default 0, soap int not null default 0,
 tomatoes int not null default 0, signs int not null default 0,
 reason text not null,
 created_at timestamptz not null default now()
);
create index town_wallet_events_owner on public.town_wallet_events(user_id,group_id);
-- Records exactly which town(s) earned for a check so undo cannot charge
-- towns joined afterward or refund a newer re-check.
create table public.town_habit_rewards (
 user_id uuid not null references auth.users on delete cascade,
 habit_id uuid not null,
 day date not null,
 checked_at timestamptz not null,
 group_id uuid references public.groups on delete cascade,
 unique nulls not distinct(habit_id,day,checked_at,group_id)
);
create index town_habit_rewards_owner on public.town_habit_rewards(user_id);

do $$ declare tbl text; begin
 foreach tbl in array array['town_wallets','unassigned_wallets','town_wallet_backfill','town_wallet_events','town_habit_rewards'] loop
  execute format('alter table public.%I enable row level security',tbl);
  execute format('revoke all on public.%I from public,anon,authenticated',tbl);
  execute format('grant all on public.%I to service_role',tbl);
 end loop;
end $$;

insert into public.town_wallet_backfill(user_id,destination_group_id,balance,food,soap,tomatoes,signs)
 select p.id,
   coalesce((nullif(current_setting('pn.wallet_backfill_overrides',true),'')::jsonb->>p.id::text)::uuid,p.group_id),
   public.pn_total_dollars(p.id),
   coalesce((select quantity from public.care_inventory where user_id=p.id and item='food'),0),
   coalesce((select quantity from public.care_inventory where user_id=p.id and item='soap'),0),
   public.pn_tomatoes(p.id),
   coalesce((select quantity from public.sign_inventory where user_id=p.id),0)
 from public.profiles p;
do $$ begin
 if exists(select 1 from public.town_wallet_backfill b where b.destination_group_id is not null
   and not exists(select 1 from public.town_memberships m where m.user_id=b.user_id and m.group_id=b.destination_group_id)) then
   raise exception 'Wallet migration destination must be one of the user towns.';
 end if;
end $$;
insert into public.town_wallets(user_id,group_id)
 select user_id,group_id from public.town_memberships;
update public.town_wallets w set balance=b.balance,food=b.food,soap=b.soap,tomatoes=b.tomatoes,signs=b.signs
 from public.town_wallet_backfill b where b.user_id=w.user_id and b.destination_group_id=w.group_id;
insert into public.unassigned_wallets(user_id,balance,food,soap,tomatoes,signs)
 select user_id,balance,food,soap,tomatoes,signs from public.town_wallet_backfill where destination_group_id is null;
insert into public.town_wallet_events(user_id,group_id,delta,food,soap,tomatoes,signs,reason)
 select user_id,destination_group_id,balance,food,soap,tomatoes,signs,'legacy_backfill' from public.town_wallet_backfill;
-- Undo of a pre-migration check debits its one backfilled wallet, not every
-- town where that same account-wide log happened to be visible.
insert into public.town_habit_rewards(user_id,habit_id,day,checked_at,group_id)
 select l.user_id,l.habit_id,l.day,l.created_at,b.destination_group_id
 from public.habit_logs l join public.town_wallet_backfill b on b.user_id=l.user_id
 where l.day=public.pn_today();

create function public.pn_wallet_change(owner_id uuid,town_id uuid,amount int,why text,
 food_delta int default 0,soap_delta int default 0,tomato_delta int default 0,sign_delta int default 0) returns void
language plpgsql security definer set search_path='' as $$
begin
 -- Callers hold the account lock. Keep the final quantities nonnegative even
 -- if a new caller forgets a stock check; balances may be negative for undo.
 if town_id is null then
  insert into public.unassigned_wallets(user_id) values(owner_id) on conflict do nothing;
  update public.unassigned_wallets set balance=balance+amount,food=food+food_delta,soap=soap+soap_delta,
   tomatoes=tomatoes+tomato_delta,signs=signs+sign_delta where user_id=owner_id;
 else
  update public.town_wallets set balance=balance+amount,food=food+food_delta,soap=soap+soap_delta,
   tomatoes=tomatoes+tomato_delta,signs=signs+sign_delta where user_id=owner_id and group_id=town_id;
  if not found then raise exception 'Your town wallet is missing. Refresh your town.'; end if;
 end if;
 insert into public.town_wallet_events(user_id,group_id,delta,food,soap,tomatoes,signs,reason)
 values(owner_id,town_id,amount,food_delta,soap_delta,tomato_delta,sign_delta,why);
end $$;
revoke all on function public.pn_wallet_change(uuid,uuid,int,text,int,int,int,int) from public,anon,authenticated;

create function public.pn_wallet_join() returns trigger
language plpgsql security definer set search_path='' as $$
declare pending public.unassigned_wallets;
begin
 perform id from public.profiles where id=new.user_id for no key update;
 insert into public.town_wallets(user_id,group_id) values(new.user_id,new.group_id) on conflict do nothing;
 delete from public.unassigned_wallets where user_id=new.user_id returning * into pending;
 if found then
  perform public.pn_wallet_change(new.user_id,new.group_id,pending.balance,'first_town',pending.food,pending.soap,pending.tomatoes,pending.signs);
  update public.town_habit_rewards set group_id=new.group_id where user_id=new.user_id and group_id is null;
 end if;
 return null;
end $$;
revoke all on function public.pn_wallet_join() from public,anon,authenticated;
create trigger pn_wallet_join after insert on public.town_memberships for each row execute function public.pn_wallet_join();

create or replace function public.pn_total_dollars(uid uuid) returns int
language sql stable security definer set search_path='' as $$
 select coalesce(case when p.group_id is null then (select balance from public.unassigned_wallets where user_id=uid)
 else (select balance from public.town_wallets where user_id=uid and group_id=p.group_id) end,0)
 from public.profiles p where p.id=uid
$$;
create or replace function public.pn_tomatoes(uid uuid) returns int
language sql stable security definer set search_path='' as $$
 select coalesce((select w.tomatoes from public.town_wallets w join public.profiles p on p.id=w.user_id and p.group_id=w.group_id where w.user_id=uid),0)
$$;
create function public.pn_wallet_stock(uid uuid,item text) returns int
language sql stable security definer set search_path='' as $$
 select coalesce((select case item when 'food' then w.food when 'soap' then w.soap when 'signs' then w.signs else w.tomatoes end
 from public.town_wallets w join public.profiles p on p.id=w.user_id and p.group_id=w.group_id where w.user_id=uid),0)
$$;
revoke all on function public.pn_wallet_stock(uuid,text) from public,anon,authenticated;
create or replace function public.pn_sack_count(owner_id uuid) returns bigint
language sql stable security definer set search_path='' as $$
 select coalesce((select w.food::bigint+w.soap+w.tomatoes+w.signs
 from public.town_wallets w join public.profiles p on p.id=w.user_id and p.group_id=w.group_id where w.user_id=owner_id),0)
$$;

create or replace function public.pn_care_action(item text, target_id uuid, expected_week date, request_id uuid, expected_town uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; locked_gid uuid; wk date; t date:=public.pn_today();
  r public.care_receipts; s public.ward_state; a public.assignments;
  balance int; remaining int; result jsonb; meter text;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  if request_id is null then raise exception 'Missing care request ID.'; end if;
  if item is null or item not in ('food','soap') then raise exception 'Choose Food or Soap.'; end if;
  -- Week rollover locks group before profiles. Use the same order.
  select group_id into locked_gid from public.profiles where id=uid;
  if target_id is not null then perform id from public.groups where id=locked_gid for update; end if;
  select group_id into gid from public.profiles where id=uid for no key update;
  select * into r from public.care_receipts c where c.user_id=uid and c.request_id=pn_care_action.request_id;
  if found then
    if r.item<>item or r.target_id is distinct from target_id or r.expected_week is distinct from expected_week then
      raise exception 'Care request ID already used.';
    end if;
    return r.result;
  end if;
  if gid is null or gid is distinct from locked_gid or (expected_town is not null and gid is distinct from expected_town) then raise exception 'Refresh your current town.'; end if;
  if target_id is null then
    if expected_week is not null then raise exception 'Invalid purchase.'; end if;
    perform public.pn_require_sack_space(uid);
    balance:=public.pn_total_dollars(uid);
    if balance<1 then raise exception 'You need 1 BUX.'; end if;
    perform public.pn_wallet_change(uid,gid,-1,'buy_'||item,case when item='food' then 1 else 0 end,case when item='soap' then 1 else 0 end);
    remaining:=public.pn_wallet_stock(uid,item);
    insert into public.bux_ledger(user_id,delta,reason) values(uid,-1,'care');
    result:=jsonb_build_object('quantity',remaining,'dollars',balance-1);
  else
    wk:=public.pn_week_start(t);
    if (select current_week from public.groups where id=gid) is distinct from wk then
      raise exception 'Start the new week, then try again.';
    end if;
    if expected_week is distinct from wk then raise exception 'Your week changed. Choose your current ward.'; end if;
    select * into a from public.assignments where group_id=gid and week_start=wk and caretaker_id=uid and starts_on<=t;
    if a.ward_id is distinct from target_id or not exists(select 1 from public.town_memberships where user_id=target_id and group_id=gid) then
      raise exception 'Choose your current ward.';
    end if;
    s:=public.pn_catch_up(gid,wk,target_id,t);
    if s is null then raise exception 'Your ward is not in town yet.'; end if;
    meter:=case when item='food' then 'fed' else 'clean' end;
    if (item='food' and s.fed>=3) or (item='soap' and s.clean>=3) then raise exception 'That meter is already full.'; end if;
    if public.pn_wallet_stock(uid,item)<1 then raise exception 'Your sack has none. Get one in the shop.'; end if;
    perform public.pn_wallet_change(uid,gid,0,'use_'||item,case when item='food' then -1 else 0 end,case when item='soap' then -1 else 0 end);
    remaining:=public.pn_wallet_stock(uid,item);
    update public.ward_state set fed=s.fed+case when item='food' then 1 else 0 end,
      clean=s.clean+case when item='soap' then 1 else 0 end,
      splatted=case when item='soap' then false else s.splatted end
      where group_id=gid and week_start=wk and ward_id=target_id;
    insert into public.town_history(group_id,kind,source_id,source_key,actor_name,actor_look,target_name,detail,occurred_at)
      select gid,'care',uid,request_id::text,p.display_name,p.look,
        case when target_id<>uid then (select display_name from public.profiles where id=target_id) end,meter,clock_timestamp()
      from public.profiles p where p.id=uid;
    result:=jsonb_build_object('quantity',remaining,'ward',target_id,'improved',meter);
  end if;
  insert into public.care_receipts values(uid,request_id,item,target_id,expected_week,result);
  return result;
end $$;

create or replace function public.buy_sign(request_id uuid, expected_town uuid) returns jsonb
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
  if gid is null or (expected_town is not null and gid is distinct from expected_town) then raise exception 'Choose your current town.'; end if;
  if not public.pn_town_expanded(gid) then raise exception 'Markers unlock when your town expands.'; end if;
  perform public.pn_require_sack_space(uid);
  balance := public.pn_total_dollars(uid);
  if balance < 3 then raise exception 'You need 3 BUX to buy a sign.'; end if;
  perform public.pn_wallet_change(uid,gid,-3,'buy_sign',0,0,0,1);
  quantity:=public.pn_wallet_stock(uid,'signs');
  insert into public.bux_ledger(user_id, delta, reason) values (uid,-3,'billboard');
  result := jsonb_build_object('signs',quantity,'dollars',balance-3);
  insert into public.sign_receipts values(uid,request_id,'buy',null,null,result);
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
  if public.pn_wallet_stock(uid,'signs')<1 then raise exception 'Your sack has no signs. Get one in the shop.'; end if;
  perform public.pn_wallet_change(uid,gid,0,'use_sign',0,0,0,-1);
  remaining:=public.pn_wallet_stock(uid,'signs');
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
  perform public.pn_wallet_change(uid,gid,-3,'write_billboard');
  insert into public.bux_ledger(user_id, delta, reason) values (uid, -3, 'billboard');
  result := jsonb_build_object('message', body, 'dollars', balance - 3, 'group_id', gid);
  insert into public.billboard_receipts values (uid, request_id, gid, body, result);
  return result;
end $$;

create or replace function public.pn_tomato_action(request_id text, target_id uuid, expected_town uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  town_id uuid;
  wk date;
  receipt public.tomato_receipts;
  outcome text;
  s public.ward_state;
begin
  if actor is null then raise exception 'Not signed in.'; end if;
  if request_id is null or length(request_id) not between 1 and 128 then
    raise exception 'Invalid request ID.';
  end if;
  perform p.id from public.profiles p where p.id in (actor, target_id)
    order by p.id for no key update;
  select * into receipt from public.tomato_receipts r
    where r.actor_id = actor and r.request_id = $1;
  if found then
    if receipt.target_id is distinct from target_id then raise exception 'Request ID already used.'; end if;
    return receipt.action <> 'already_hit';
  end if;
  select p.group_id into town_id from public.profiles p where p.id = actor;
  if town_id is null then raise exception 'Join a town first.'; end if;
  if expected_town is not null and town_id is distinct from expected_town then raise exception 'Refresh your current town.'; end if;
  if target_id is null then
    perform public.pn_require_sack_space(actor);
    if public.pn_total_dollars(actor) < 2 then raise exception 'You need 2 BUX.'; end if;
    perform public.pn_wallet_change(actor,town_id,-2,'buy_tomato',0,0,1);
    outcome := 'buy';
  else
    if not exists (
      select 1 from public.town_memberships m where m.user_id = target_id and m.group_id = town_id
    ) then raise exception 'Choose a member of your town.'; end if;
    select g.current_week into wk from public.groups g where g.id = town_id;
    if exists (select 1 from public.assignments a
      where a.group_id = town_id and a.week_start = wk and a.starts_on <= public.pn_today()
        and a.caretaker_id = actor and a.ward_id = target_id) then
      raise exception 'You cannot throw a tomato at your own ward.';
    end if;
    s := public.pn_catch_up(town_id, wk, $2, public.pn_today());
    if s is null then raise exception 'They''re at the bus stop. Tomatoes only reach people in town this week.'; end if;
    if s.splatted then
      outcome := 'already_hit';
    elsif s.clean = 0 then
      raise exception 'Their Clean is already at 0.';
    else
      if public.pn_tomatoes(actor) < 1 then raise exception 'You need a tomato.'; end if;
      update public.ward_state w set clean = s.clean - 1, splatted = true
       where w.group_id = town_id and w.week_start = wk and w.ward_id = $2;
      perform public.pn_wallet_change(actor,town_id,0,'throw_tomato',0,0,-1);
      outcome := 'throw';
    end if;
  end if;
  insert into public.tomato_receipts (actor_id, request_id, target_id, action)
    values (actor, $1, $2, outcome);
  return outcome <> 'already_hit';
end $$;

create or replace function public.pn_town() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid:=auth.uid(); t date:=public.pn_today(); ws date:=public.pn_week_start(t);
  me record; g record; members jsonb; ring_week date;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select * into me from public.profiles where id=uid;
  if not found then return jsonb_build_object('today',t,'week_start',ws,'me',null,'towns','[]'::jsonb); end if;
  select * into g from public.groups where id=me.group_id;
  ring_week:=coalesce(g.current_week,ws);
  select coalesce(jsonb_agg(member order by (member->>'slot')::int),'[]'::jsonb) into members from (
    select jsonb_build_object(
      'id',p.id,'name',p.display_name,'pronouns',p.pronouns,'look',p.look,'slot',m.slot,
      'leaving',m.leaving,
      'ready',(p.look is not null and public.pn_active_habit_count(p.id,t)>0),
      'in_ring',(asg_c.caretaker_id is not null),
      'ward_id',asg_c.ward_id,'caretaker_id',asg_w.caretaker_id,
      'tomatoed',coalesce(case when st.ward_id is not null then st.splatted end,false),
      'clean',case when st.ward_id is not null then greatest(0,st.clean-public.pn_drain_count(st.drained_through,st.week_start,t)) end,
      'fed',case when st.ward_id is not null then greatest(0,st.fed-public.pn_drain_count(st.drained_through,st.week_start,t)) end,
      'dollars',case when p.id=uid then public.pn_total_dollars(p.id) else null end,
      'habit_names',(select coalesce(jsonb_agg(h.name order by h.position,h.id),'[]'::jsonb)
        from public.habits h where h.user_id=p.id and h.starts_on<=t and (h.ends_on is null or h.ends_on>t)),
      'days',(select jsonb_agg(jsonb_build_object('day',d::date,
        'done',case when d::date<=t then (select count(*) from public.habit_logs hl where hl.user_id=p.id and hl.day=d::date) end,
        'total',public.pn_active_habit_count(p.id,d::date)) order by d)
        from generate_series(ws,ws+6,interval '1 day') d)
    ) member
    from public.town_memberships m join public.profiles p on p.id=m.user_id
    left join public.assignments asg_c on asg_c.group_id=m.group_id and asg_c.week_start=ring_week and asg_c.caretaker_id=p.id
    left join public.assignments asg_w on asg_w.group_id=m.group_id and asg_w.week_start=ring_week and asg_w.ward_id=p.id
    left join public.ward_state st on st.group_id=m.group_id and st.week_start=ring_week and st.ward_id=p.id
    where m.group_id=me.group_id and me.group_id is not null
  ) visible_members;
  return jsonb_build_object(
    'economy_version',2,'today',t,'week_start',ws,'towns',public.pn_my_towns(),
    'me',jsonb_build_object('id',me.id,'name',me.display_name,'pronouns',me.pronouns,'look',me.look,
      'food',public.pn_wallet_stock(uid,'food'),
      'soap',public.pn_wallet_stock(uid,'soap'),
      'signs',public.pn_wallet_stock(uid,'signs'),
      'tomatoes',public.pn_tomatoes(uid),'group_id',me.group_id,'leaving',me.leaving,'reveal_seen_week',me.reveal_seen_week),
    'group',case when g.id is null then null else jsonb_build_object(
      'id',g.id,'name',g.name,'invite_code',g.invite_code,'creator_id',g.creator_id,
      'billboard',(select b.message from public.town_billboards b where b.group_id=g.id),
      'billboard_by',(select b.author_name from public.town_billboards b where b.group_id=g.id),
      'started_on',g.started_on,'current_week',g.current_week,
      'needs_rollover',(g.current_week is not null and g.current_week<ws)) end,
    'members',members,
    'last_ring',(select coalesce(jsonb_agg(jsonb_build_object('caretaker_id',caretaker_id,'ward_id',ward_id)),'[]'::jsonb)
      from public.assignments where group_id=me.group_id and week_start=ring_week-7)
  );
end $$;

create function public.pn_wallet_habit_earned() returns trigger
language plpgsql security definer set search_path='' as $$
declare gid uuid; awarded boolean:=false;
begin
 for gid in select group_id from public.town_memberships where user_id=new.user_id order by group_id loop
  perform public.pn_wallet_change(new.user_id,gid,new.bux,'habit');
  insert into public.town_habit_rewards values(new.user_id,new.habit_id,new.day,new.created_at,gid);
  awarded:=true;
 end loop;
 if not awarded then
  perform public.pn_wallet_change(new.user_id,null,new.bux,'habit');
  insert into public.town_habit_rewards values(new.user_id,new.habit_id,new.day,new.created_at,null);
 end if;
 return null;
end $$;
revoke all on function public.pn_wallet_habit_earned() from public,anon,authenticated;
create trigger pn_wallet_habit_earned after insert on public.habit_logs
 for each row execute function public.pn_wallet_habit_earned();

create function public.pn_wallet_undo(uid uuid,habit uuid,d date,version timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
 for gid in select r.group_id from public.town_habit_rewards r
  where r.user_id=uid and r.habit_id=habit and r.day=d and r.checked_at=version order by r.group_id loop
  perform public.pn_wallet_change(uid,gid,-1,'undo');
 end loop;
 delete from public.town_habit_rewards r where r.user_id=uid and r.habit_id=habit and r.day=d and r.checked_at=version;
end $$;
revoke all on function public.pn_wallet_undo(uuid,uuid,date,timestamptz) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.undo_habit(habit uuid, on_day date DEFAULT NULL::date, request_id uuid DEFAULT gen_random_uuid(), expected_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid(); t date := public.pn_today(); d date := coalesce(on_day, public.pn_today());
  l public.habit_logs; a public.assignments; s public.ward_state; gid uuid; pname text; plook jsonb;
  receipt public.undo_receipts; result jsonb; rewarded_towns uuid[];
  nc int; nf int; ns boolean; money_before int; clean_before int; fed_before int;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  perform p.id from public.profiles p where p.id = uid for no key update;
  if request_id is null then raise exception 'Missing undo request ID.'; end if;
  select * into receipt from public.undo_receipts r where r.user_id = uid and r.request_id = undo_habit.request_id;
  if found then
    if receipt.habit_id <> habit or receipt.day <> d then raise exception 'Undo request ID already used.'; end if;
    return receipt.result;
  end if;
  if not exists (select 1 from public.habits h where h.id = habit and h.user_id = uid) then raise exception 'That habit is not yours.'; end if;
  if d <> t then raise exception 'Only today''s habits can be undone.'; end if;
  select * into l from public.habit_logs hl where hl.habit_id = habit and hl.user_id = uid and hl.day = d for update;
  if not found then
    result := jsonb_build_object('changed', false);
    insert into public.undo_receipts values (uid, request_id, habit, d, result);
    return result;
  end if;
  if expected_created_at is not null and l.created_at <> expected_created_at then
    raise exception 'This habit changed. Refresh and try again.';
  end if;

  money_before := public.pn_total_dollars(uid);
  if l.improves is not null then
    select g.* into a from public.assignments g
      join public.profiles p on p.id = uid and p.group_id = g.group_id
      where g.caretaker_id = uid and g.week_start = public.pn_week_start(d) and g.starts_on <= d;
    if a.ward_id is not null then
      s := public.pn_catch_up(a.group_id, a.week_start, a.ward_id, t);
      if s is not null then
        clean_before := s.clean; fed_before := s.fed;
        select u.new_clean, u.new_fed, u.new_splatted into nc, nf, ns from public.pn_after_undo(s.clean, s.fed, s.splatted, l.improves) u;
        update public.ward_state w set clean = nc, fed = nf, splatted = ns
         where w.group_id = a.group_id and w.week_start = a.week_start and w.ward_id = a.ward_id;
      end if;
    end if;
  end if;

  select array_agg(r.group_id) into rewarded_towns from public.town_habit_rewards r
   where r.user_id=uid and r.habit_id=habit and r.day=d and r.checked_at=l.created_at;
  perform public.pn_wallet_undo(uid,habit,d,l.created_at);
  perform set_config('pn.undo', habit::text || ':' || d::text, true);
  delete from public.habit_logs hl where hl.habit_id = habit and hl.day = d;
  perform set_config('pn.undo', '', true);
  -- Keep the legacy ledger auditable. Wallet changes above are authoritative
  -- and debit exactly the wallets that originally received this check.
  insert into public.bux_ledger (user_id, delta, reason, habit_id, day) values (uid, l.bux - 1, 'undo', habit, d);

  -- History keeps the original check and adds the undo. The check's key is freed so a re-check can log again.
  update public.town_history set source_key = source_key || ':undone:' || gen_random_uuid()::text
   where kind = 'task' and source_id = habit and source_key = d::text;
  select p.display_name, p.look into pname, plook from public.profiles p where p.id = uid;
  insert into public.town_history (group_id, kind, source_id, source_key, actor_name, actor_look, detail, occurred_at)
    select rewarded_town, 'undo', habit, d::text || ':undo:' || gen_random_uuid()::text, pname, plook, 'undo', now()
    from unnest(rewarded_towns) rewarded_town where rewarded_town is not null;

  result := jsonb_build_object('changed', true, 'improved', l.improves, 'bux_refunded', l.bux,
    'clean_before', clean_before, 'clean', nc, 'fed_before', fed_before, 'fed', nf,
    'dollars_before', money_before, 'dollars', public.pn_total_dollars(uid));
  insert into public.undo_receipts values (uid, request_id, habit, d, result);
  return result;
end $function$;

create or replace function public.daily_check_in(expected_user uuid, expected_day date, request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); r public.daily_check_in_receipts; result jsonb; balance int; gid uuid; awarded boolean:=false;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  -- Prevent an in-flight client operation from following a switch of accounts.
  if expected_user is distinct from uid then raise exception 'Your account changed.'; end if;
  if expected_day is null or request_id is null then raise exception 'Missing check-in day or request ID.'; end if;
  -- The same lock as habit earnings, undo, care, signs and tomato purchases.
  perform id from public.profiles where id=uid for no key update;
  if not found then raise exception 'Your profile is missing.'; end if;
  select * into r from public.daily_check_in_receipts c
    where c.user_id=uid and c.request_id=daily_check_in.request_id;
  if found then
    if r.day<>expected_day then raise exception 'Check-in request ID already used.'; end if;
    return r.result; -- A lost response can be recovered even after 3am.
  end if;
  -- Never translate an old, uncommitted request into a claim for the new day.
  if expected_day<>public.pn_today() then
    return jsonb_build_object('user_id',uid,'day',expected_day,'awarded',false,'status','stale');
  end if;
  if exists(select 1 from public.daily_check_in_receipts c where c.user_id=uid and c.day=expected_day) then
    return jsonb_build_object('user_id',uid,'day',expected_day,'awarded',false,'status','already_claimed');
  end if;
  balance:=public.pn_total_dollars(uid);
  for gid in select group_id from public.town_memberships where user_id=uid order by group_id loop
    perform public.pn_wallet_change(uid,gid,1,'daily_check_in');
    awarded:=true;
  end loop;
  if not awarded then perform public.pn_wallet_change(uid,null,1,'daily_check_in'); end if;
  insert into public.bux_ledger(user_id,day,delta,reason) values(uid,expected_day,1,'daily_check_in');
  result:=jsonb_build_object('user_id',uid,'day',expected_day,'awarded',true,'status','awarded','dollars',balance+1);
  insert into public.daily_check_in_receipts values(uid,expected_day,request_id,result);
  return result;
end $$;

create function public.pn_wallet_practice_grant() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.reason='practice_grant' then
  perform id from public.profiles where id=new.user_id for no key update;
  perform public.pn_wallet_change(new.user_id,(select group_id from public.profiles where id=new.user_id),new.delta,'practice_grant');
 end if;
 return null;
end $$;
revoke all on function public.pn_wallet_practice_grant() from public,anon,authenticated;
create trigger pn_wallet_practice_grant after insert on public.bux_ledger
 for each row execute function public.pn_wallet_practice_grant();

create or replace function public.pn_care_action(item text,target_id uuid,expected_week date,request_id uuid) returns jsonb
language sql security definer set search_path='' as $$select public.pn_care_action(item,target_id,expected_week,request_id,null)$$;
create function public.buy_care(item text,request_id uuid,expected_town uuid) returns jsonb
language sql security definer set search_path='' as $$select public.pn_care_action(item,null,null,request_id,expected_town)$$;
create function public.use_care(item text,target_id uuid,expected_week date,request_id uuid,expected_town uuid) returns jsonb
language plpgsql security definer set search_path='' as $$begin
 if target_id is null then raise exception 'Choose your current ward.'; end if;
 return public.pn_care_action(item,target_id,expected_week,request_id,expected_town);
end $$;
create or replace function public.buy_sign(request_id uuid) returns jsonb
language sql security definer set search_path='' as $$select public.buy_sign(request_id,null)$$;
create or replace function public.pn_tomato_action(request_id text,target_id uuid) returns boolean
language sql security definer set search_path='' as $$select public.pn_tomato_action(request_id,target_id,null)$$;
create function public.buy_tomato(request_id text,expected_town uuid) returns void
language sql security definer set search_path='' as $$select public.pn_tomato_action(request_id,null,expected_town)$$;
create function public.throw_tomato(target_id uuid,request_id text,expected_town uuid) returns boolean
language plpgsql security definer set search_path='' as $$begin
 if target_id is null then raise exception 'Choose a target.'; end if;
 return public.pn_tomato_action(request_id,target_id,expected_town);
end $$;
revoke all on function public.pn_care_action(text,uuid,date,uuid,uuid),public.pn_tomato_action(text,uuid,uuid) from public,anon,authenticated;
revoke all on function public.buy_care(text,uuid,uuid),public.use_care(text,uuid,date,uuid,uuid),public.buy_sign(uuid,uuid),public.buy_tomato(text,uuid),public.throw_tomato(uuid,text,uuid) from public,anon;
grant execute on function public.buy_care(text,uuid,uuid),public.use_care(text,uuid,date,uuid,uuid),public.buy_sign(uuid,uuid),public.buy_tomato(text,uuid),public.throw_tomato(uuid,text,uuid) to authenticated;

notify pgrst,'reload schema';
commit;
