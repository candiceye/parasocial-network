-- History says which habit was checked off or undone.
begin;

CREATE OR REPLACE FUNCTION public.pn_history(before_cursor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cursor_time timestamptz := 'infinity';
  cursor_id uuid := 'ffffffff-ffff-ffff-ffff-ffffffffffff';
  cursor_data jsonb;
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  if before_cursor is not null then
    cursor_data := before_cursor::jsonb;
    cursor_time := (cursor_data->>0)::timestamptz;
    cursor_id := (cursor_data->>1)::uuid;
    if cursor_time is null or cursor_id is null then raise exception 'Invalid history cursor.'; end if;
  end if;
  return (
    with probe as materialized (
      select id,kind,actor_name,actor_look,target_name,detail,occurred_at,
        case when kind in ('task', 'undo') then (select h.user_id from public.habits h where h.id = source_id)
             else source_id end as actor_id,
        -- Town members can already see each other's habit names, so the feed names the habit too.
        case when kind in ('task', 'undo') then (select h.name from public.habits h where h.id = source_id) end as habit_name
      from public.town_history
      where group_id = public.pn_my_group() and occurred_at <= now()
        and (occurred_at,id) < (cursor_time,cursor_id)
      order by occurred_at desc,id desc limit 11
    ), page as (
      select * from probe order by occurred_at desc,id desc limit 10
    )
    select jsonb_build_object(
      'events',coalesce(jsonb_agg(to_jsonb(page) order by occurred_at desc,id desc),'[]'::jsonb),
      'nextCursor',case when (select count(*) from probe) = 11 then
        (select jsonb_build_array(p.occurred_at,p.id)::text from page p order by p.occurred_at,p.id limit 1) end
    ) from page
  );
end $function$;

commit;
