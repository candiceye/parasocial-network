-- Sabotage now counts in the ranking: a tomato's lost Clean point and a locust swarm's damage
-- lower the caretaker's score from the moment they land, like any other drop.
begin;

CREATE OR REPLACE FUNCTION public.pn_week_scores(gid uuid, wk date, until timestamp with time zone)
 RETURNS TABLE(caretaker_id uuid, ward_id uuid, fine_seconds double precision, level_seconds double precision, total_seconds double precision)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a record; r record; c int; f int; dt date; b timestamptz; cur timestamptz; seg_end timestamptz; span double precision;
begin
  for a in select x.caretaker_id, x.ward_id from public.assignments x where x.group_id = gid and x.week_start = wk loop
    caretaker_id := a.caretaker_id; ward_id := a.ward_id;
    fine_seconds := 0; level_seconds := 0; total_seconds := 0;
    for r in
      select l.at, l.clean, l.fed, l.splatted, l.drained_through, lead(l.at) over (order by l.id) as next_at
      from public.ward_state_log l
      where l.group_id = gid and l.week_start = wk and l.ward_id = a.ward_id
      order by l.id
    loop
      seg_end := least(coalesce(r.next_at, until), until);
      continue when r.at >= seg_end;
      c := r.clean; f := r.fed; cur := r.at; dt := r.drained_through;
      loop
        dt := dt + 1;
        b := (dt + time '03:00') at time zone 'America/Los_Angeles';
        -- Sunday is the last drain of a week. Monday's boundary is the reset.
        if dt > wk + 6 or b >= seg_end then b := seg_end; end if;
        b := greatest(b, cur);
        span := extract(epoch from b - cur);
        total_seconds := total_seconds + span;
        level_seconds := level_seconds + span * (c + f);
        if c >= 2 and f >= 2 then fine_seconds := fine_seconds + span; end if;
        exit when b >= seg_end;
        c := greatest(0, c - 1); f := greatest(0, f - 1); cur := b;
      end loop;
    end loop;
    return next;
  end loop;
end $function$;

commit;
