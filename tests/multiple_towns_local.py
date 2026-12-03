"""One account in several towns: shared habits, switching, leaving and disbanding."""
import json
from local_postgres import bootstrap, migrate, run_local

A, B, C = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 4)]
DAY, WEEK = '2026-11-24', '2026-11-23'


def exercise(env):
    sql = bootstrap(env)
    migrate(sql)
    sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{DAY}'$$")
    sql(f"insert into auth.users(id,email) values ('{A}','a'),('{B}','b'),('{C}','c')")
    for actor in (A, B, C):
        sql("select set_initial_habits(array['Walk'])", actor)
        sql(f"update profiles set look='{{}}' where id='{actor}'")
    code = lambda gid: sql(f"select invite_code from groups where id='{gid}'")
    one = sql("select create_group('One')", A)
    two = sql("select create_group('Two')", C)
    sql(f"select join_group('{code(one)}')", B)
    sql(f"select join_group('{code(two)}')", B)
    # B lives in both towns and is viewing the newest one.
    towns = json.loads(sql("select pn_town()->'towns'", B))
    assert [t['name'] for t in towns] == ['One', 'Two'], towns
    assert [t['selected'] for t in towns] == [False, True], towns
    assert sql(f"select count(*) from town_memberships where user_id='{B}'") == '2'
    # Both towns list B as a resident, whichever town B is viewing.
    for gid, actor in ((one, A), (two, C)):
        ids = [m['id'] for m in json.loads(sql("select pn_town()->'members'", actor))]
        assert B in ids, (gid, ids)
    # Both towns can see B's profile under RLS.
    assert sql(f"select count(*) from profiles where id='{B}'", A) == '1'
    assert sql(f"select count(*) from profiles where id='{B}'", C) == '1'
    assert sql(f"select count(*) from profiles where id='{C}'", A) == '0'
    # Start both weeks; B is in each ring.
    for gid, people in ((one, [A, B]), (two, [B, C])):
        pairs = json.dumps([{'caretaker': people[0], 'ward': people[1]}, {'caretaker': people[1], 'ward': people[0]}])
        sql(f"select pn_apply_week('{gid}','{WEEK}','{DAY}','{pairs}')")
    # One check shows up in both towns' history.
    habit = sql(f"select id from habits where user_id='{B}' limit 1")
    sql(f"select log_habit('{habit}',null::text)", B)
    assert sql(f"select count(distinct group_id) from town_history where kind='task' and source_id='{habit}'") == '2'
    sql(f"select undo_habit('{habit}','{DAY}',gen_random_uuid())", B)
    assert sql(f"select count(distinct group_id) from town_history where kind='undo' and source_id='{habit}'") == '2'
    # Switching keeps membership in both.
    sql(f"select pn_switch_town('{one}')", B)
    assert sql(f"select group_id from profiles where id='{B}'") == one
    assert sql("select pn_town()->'group'->>'name'", B) == 'One'
    sql(f"select pn_switch_town('{two}')", B)
    sql(f"select pn_switch_town('{one}')", C, fails='not in that town')
    # B can view a member's day only in the town B is viewing.
    sql(f"select pn_member_day('{C}','{DAY}')", B)
    sql(f"select pn_member_day('{A}','{DAY}')", B, fails='current member')
    # Leaving Two takes effect at rollover and falls back to One.
    sql("select set_leaving(true)", B)
    next_week = '2026-11-30'
    pairs = json.dumps([{'caretaker': C, 'ward': C}])
    sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{next_week}'$$")
    sql(f"select pn_apply_week('{two}','{next_week}','{next_week}','{pairs}')")
    assert sql(f"select count(*) from town_memberships where user_id='{B}'") == '1'
    assert sql(f"select group_id from profiles where id='{B}'") == one
    # Disbanding One sends A and B to no town (their only remaining one).
    sql(f"select join_group('{code(two)}')", B)
    sql(f"select pn_switch_town('{one}')", B)
    sql(f"select disband_town('{one}','One')", A)
    assert sql(f"select group_id from profiles where id='{B}'") == two, 'B falls back to Two'
    assert sql(f"select coalesce(group_id::text,'none') from profiles where id='{A}'") == 'none'
    assert sql(f"select count(*) from town_memberships where group_id='{one}'") == '0'
    print('multiple towns: ok')


run_local(exercise)
