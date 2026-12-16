"""Caretaker leaderboard: meter log, scoring across drains and tomatoes, crown and dunce cap."""
import json
from local_postgres import bootstrap, migrate, run_local
A, B, C, D, G, S = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 7)]
WK = '2026-11-30'


def exercise(env):
    sql = bootstrap(env); migrate(sql, upto='no_midweek_delete.sql')
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-01'$$")
    sql(f"""insert into auth.users(id,email) values('{A}','a'),('{B}','b'),('{C}','c'),('{D}','d');
    update profiles set display_name=case id when '{A}' then 'Ana' when '{B}' then 'Bo' when '{C}' then 'Cy' else 'Di' end, look='{{}}';
    insert into groups(id,name,creator_id,current_week,started_on) values('{G}','Town','{A}','{WK}','{WK}'),('{S}','Solo','{D}','{WK}','{WK}');
    insert into town_memberships(user_id,group_id,slot) values('{A}','{G}',0),('{B}','{G}',1),('{C}','{G}',2),('{D}','{S}',0);
    update profiles set group_id='{G}' where id in ('{A}','{B}','{C}'); update profiles set group_id='{S}' where id='{D}';
    insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values
      ('{G}','{WK}','{WK}','{A}','{B}'),('{G}','{WK}','{WK}','{B}','{C}'),('{G}','{WK}','{WK}','{C}','{A}'),('{S}','{WK}','{WK}','{D}','{D}');""")
    migrate(sql, after='no_midweek_delete.sql')
    # The migration snapshots wards already in the ring, and the trigger logs later changes.
    assert sql("select count(*) from ward_state_log") == '4'
    sql(f"update ward_state set fed=2 where ward_id='{B}'")
    assert sql(f"select count(*), max(fed) filter (where id=(select max(id) from ward_state_log)) from ward_state_log where ward_id='{B}'") == '2|2'

    # A new week's ring logs each ward's starting state through the assignment trigger.
    sql(f"insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values('{S}','2026-12-07','2026-12-07','{D}','{D}')")
    assert sql("select clean, fed from ward_state_log where week_start='2026-12-07'") == '3|3'
    sql("delete from assignments where week_start='2026-12-07'")
    assert sql("select count(*) from ward_state_log where week_start='2026-12-07'") == '0'

    # Replace the log with a known week. Times are Pacific; drains fall at 3am.
    def at(day, clock): return f"(timestamp '{day} {clock}' at time zone 'America/Los_Angeles')"
    def log(ward, day, clock, clean, fed, splat, through, town=G):
        sql(f"insert into ward_state_log(group_id,week_start,ward_id,at,clean,fed,splatted,drained_through) values('{town}','{WK}','{ward}',{at(day, clock)},{clean},{fed},{splat},'{through}')")
    sql("delete from ward_state_log")
    start = ('2026-11-30', '03:00')
    # Bo (Ana's ward): never looked after. 3/3 Mon, 2/2 Tue, 1/1 Wed, then 0/0. Fine for 2 of 6.375 days.
    log(B, *start, 3, 3, 'false', '2026-11-30')
    # Cy (Bo's ward): topped up to 3/3 every morning at 3am, logged right after each drain is applied.
    log(C, *start, 3, 3, 'false', '2026-11-30')
    for d in range(1, 7): log(C, f'2026-12-{d:02}', '03:00', 3, 3, 'false', f'2026-12-{d:02}')
    # Ana (Cy's ward): kept at 2/2 all week even though she was tomatoed Tuesday noon. A splat itself changes nothing:
    # only the bars count, and Cy kept them at 2.
    log(A, *start, 3, 3, 'false', '2026-11-30')
    log(A, '2026-12-01', '12:00', 2, 2, 'true', '2026-12-01')
    for d in range(2, 7): log(A, f'2026-12-{d:02}', '03:00', 2, 2, 'true', f'2026-12-{d:02}')
    log(D, *start, 3, 3, 'false', '2026-11-30', S)

    until = at('2026-12-06', '12:00')
    scores = {r.split('|')[0]: [float(x) for x in r.split('|')[1:]] for r in
              sql(f"select caretaker_id, fine_seconds, level_seconds, total_seconds from pn_week_scores('{G}','{WK}',{until})").splitlines()}
    week = 6 * 86400 + 9 * 3600
    assert scores[A] == [2 * 86400, 86400 * (6 + 4 + 2), week], scores[A]   # Bo: 3/3 Mon, 2/2 Tue, 1/1 Wed, then 0/0
    assert scores[B] == [week, week * 6, week], scores[B]
    assert scores[C][0] == week and scores[C][2] == week, scores[C]
    # A later state logged late still drains at each boundary it skipped.
    assert sql(f"select fine_seconds from pn_week_scores('{S}','{WK}',{until})") == str(2 * 86400)

    # Monday's standing is the whole week that just ended. The score is how full the ward's bars were on average:
    # Bo kept Cy full (100%), Cy kept Ana at 2 of 3 after Monday (71%), Ana let Bo run down (29%).
    sql(f"update groups set started_on='2026-11-23'")
    assert sql(f"select pn_decide_standing('{G}','2026-12-07')") == 't'
    assert sql(f"select pn_decide_standing('{G}','2026-12-07')") == 'f'   # decided once
    res = json.loads(sql(f"select to_jsonb(r) from town_standings r where group_id='{G}'"))
    assert [(r['name'], r['pct'], r['place']) for r in res['rows']] == [('Bo', 100, 1), ('Cy', 71, 2), ('Ana', 29, 3)], res['rows']
    assert res['week_start'] == WK and set(res['crown_ids']) == {B} and res['dunce_id'] == A

    # Midweek counts the week so far: by Wednesday 3am the two wards that were not topped up have each had one day
    # at 2 of 3 (83%). Only a full ward is first, and 70% or more spares last place the cap.
    sql("delete from town_standings")
    sql(f"select pn_decide_standing('{G}','2026-12-02')")
    res = json.loads(sql(f"select to_jsonb(r) from town_standings r where group_id='{G}'"))
    assert [(r['pct'], r['place']) for r in res['rows']] == [(100, 1), (83, 2), (83, 2)] and set(res['crown_ids']) == {B} and res['dunce_id'] is None
    # By Friday Ana's ward has been hungry since Wednesday.
    sql(f"select pn_decide_standing('{G}','2026-12-04')")
    res = json.loads(sql(f"select to_jsonb(r) from town_standings r where group_id='{G}' and day='2026-12-04'"))
    assert res['rows'][-1]['name'] == 'Ana' and res['rows'][-1]['pct'] == 50 and res['dunce_id'] == A and set(res['crown_ids']) == {B}
    assert [r['pct'] for r in res['rows']] == [100, 75, 50]

    # A town's first week has no ranking, and one person alone gets no crown.
    sql("delete from town_standings")
    sql(f"update groups set started_on='{WK}' where id='{G}'")
    assert sql(f"select pn_decide_standing('{G}','2026-12-04')") == 'f'
    sql(f"select pn_decide_standing('{S}','2026-12-04')")
    assert sql(f"select crown_ids='{{}}' and dunce_id is null and jsonb_array_length(rows)=1 from town_standings where group_id='{S}'") == 't'

    # The tick saves today's standing once per town. Residents read their own town's.
    sql("delete from town_standings; update groups set started_on='2026-11-23'")
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-05'$$")
    assert sql("select pn_decide_standings()") == '2' and sql("select pn_decide_standings()") == '0'
    board = json.loads(sql("select pn_board()", A))
    assert board['day'] == '2026-12-05' and set(board['crown_ids']) == {B} and board['dunce_id'] == A and len(board['rows']) == 3
    sql("select pn_board()", fails='Not signed in')
    sql("set role authenticated; select * from town_standings", fails='permission denied')
    sql("set role authenticated; select pn_decide_standings()", fails='permission denied')
    # Standings older than yesterday stop applying.
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-08'$$")
    assert sql("select pn_board()", A) == ''
    # More than 3 tied for first is no real leader: the last winners keep the crown, if they are still ranked.
    T = '00000000-0000-4000-8000-000000000020'; P = [f'00000000-0000-4000-8000-{i:012}' for i in range(21, 26)]
    sql("insert into auth.users(id,email) values" + ",".join(f"('{p}','p{i}')" for i, p in enumerate(P)))
    sql(f"""insert into groups(id,name,creator_id,current_week,started_on) values('{T}','Five','{P[0]}','{WK}','2026-11-23');
    insert into town_memberships(user_id,group_id,slot) select id, '{T}', row_number() over (order by id) - 1 from auth.users where email like 'p%';
    update profiles set display_name='P', look='{{}}', group_id='{T}' where id in (select id from auth.users where email like 'p%');""")
    for i, p in enumerate(P):
        sql(f"insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values('{T}','{WK}','{WK}','{p}','{P[(i + 1) % 5]}')")
    sql(f"delete from ward_state_log where group_id='{T}'")
    for p in P: log(p, *start, 3, 3, 'false', '2026-11-30', T)
    def crowns(day):
        assert sql(f"select pn_decide_standing('{T}','{day}')") == 't'
        return set(json.loads(sql(f"select to_jsonb(crown_ids) from town_standings where group_id='{T}' and day='{day}'")))
    # Tuesday: all five are at 100%. Nobody held it before, so nobody has it yet.
    assert crowns('2026-12-01') == set()
    # Last week's winner keeps it through the tie, and someone who left the ranking does not.
    sql(f"update town_standings set crown_ids='{{{P[0]},{D}}}' where group_id='{T}'")
    assert crowns('2026-12-02') == {P[0]}
    # Two wards slip (the wards of the last and first caretaker), so three are tied for first: a real lead, shared.
    log(P[0], '2026-12-02', '12:00', 0, 0, 'false', '2026-12-02', T); log(P[1], '2026-12-02', '12:00', 0, 0, 'false', '2026-12-02', T)
    assert crowns('2026-12-03') == {P[1], P[2], P[3]}
    print('caretaker board ok')


if __name__ == '__main__':
    run_local(exercise)
