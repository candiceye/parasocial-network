"""Welfare dogs visit a caretaker who can afford to help a ward left stinky or hungry for a full day."""
import json
from local_postgres import bootstrap, migrate, run_local

USERS = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 6)]
A, B, C, D, E = USERS
DAY, WEEK = '2026-12-10', '2026-12-07'
TODAY = "((now() at time zone 'America/Los_Angeles') - interval '3 hours')::date"


def exercise(env):
    sql = bootstrap(env)
    migrate(sql)
    sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{DAY}'$$")
    for i, uid in enumerate(USERS):
        sql(f"insert into auth.users(id,email) values('{uid}','person{i}')")
        sql("select set_initial_habits(array['Walk','Read'])", uid)
        sql(f"update profiles set look='{{}}' where id='{uid}'")
    town = sql("select create_group('Town')", A)
    solo = sql("select create_group('Solo')", D)
    code = sql(f"select invite_code from groups where id='{town}'")
    for uid in (B, C):
        sql(f"select join_group('{code}')", uid)
    def start(gid, people):
        pairs = json.dumps([{'caretaker': p, 'ward': people[(i + 1) % len(people)]} for i, p in enumerate(people)])
        sql(f"select pn_apply_week('{gid}','{WEEK}','{DAY}','{pairs}')")
    start(town, [A, B, C])   # A looks after B, B after C, C after A
    start(solo, [D])
    def wallet(uid, bux, food=0, soap=0, gid=town):
        sql(f"update town_wallets set balance={bux}, food={food}, soap={soap} where group_id='{gid}' and user_id='{uid}'")
    def states(ward, rows, gid=town):
        """Replace a ward's logged states: (hours ago, clean, fed, days since its drains were applied)."""
        sql(f"delete from ward_state_log where group_id='{gid}' and ward_id='{ward}'")
        for hours, clean, fed, stale in rows:
            sql(f"insert into ward_state_log(group_id,week_start,ward_id,at,clean,fed,splatted,drained_through) "
                f"values('{gid}','{WEEK}','{ward}',now() - interval '{hours} hours',{clean},{fed},false,{TODAY} - {stale})")
    def visits(viewer=A):
        return json.loads(sql("select pn_welfare()", viewer))
    for uid in (A, B, C):
        wallet(uid, 3)

    # A fresh week: everyone is full, so nobody is visited.
    assert visits() == []

    # B has been stinky for 30 hours and A can afford Soap: the dogs visit A. Fed is fine.
    states(B, [(30, 1, 3, 0)])
    wallet(A, 3, food=2, soap=1)
    [v] = visits()
    assert (v['caretaker_id'], v['ward_id'], v['stinky'], v['hungry']) == (A, B, True, False), v
    assert (v['bux'], v['food'], v['soap']) == (3, 2, 1), v
    # Everyone in town sees the same visit, including the caretaker.
    assert visits(C) == visits(A) == visits(B)

    # Only 5 hours so far: not yet.
    states(B, [(5, 1, 3, 0)])
    assert visits() == []

    # No Soap and no BUX: A cannot help, so no dogs. Food alone does not buy Soap.
    states(B, [(30, 1, 3, 0)])
    wallet(A, 0, food=2, soap=0)
    assert visits() == []
    # One Soap in the sack is enough, even with no BUX.
    wallet(A, 0, soap=1)
    assert [x['caretaker_id'] for x in visits()] == [A]

    # One Soap from 0 to 1 is still stinky: the dogs stay, and the clock keeps running.
    wallet(A, 2)
    states(B, [(40, 0, 3, 0), (1, 1, 3, 0)])
    [v] = visits()
    assert v['stinky'] is True
    # Back to 2: they leave at once.
    states(B, [(40, 0, 3, 0), (2, 1, 3, 0), (1, 2, 3, 0)])
    assert visits() == []

    # Plain neglect: full three days ago, never touched since. Both bars drained to 1 at yesterday's 3am.
    states(B, [(72, 3, 3, 3)])
    [v] = visits()
    assert (v['stinky'], v['hungry']) == (True, True), v
    # Hungry counts on its own too, and needs Food or BUX.
    states(B, [(30, 3, 1, 0)])
    wallet(A, 0, food=1)
    [v] = visits()
    assert (v['stinky'], v['hungry']) == (False, True), v
    wallet(A, 0, soap=4)
    assert visits() == []

    # Two caretakers at once.
    wallet(A, 1); wallet(B, 1)
    states(C, [(26, 1, 1, 0)])
    assert sorted(x['caretaker_id'] for x in visits()) == sorted([A, B])

    # A town of one looks after themself: never visited. Other towns see only their own.
    wallet(D, 5, gid=solo)
    states(D, [(48, 0, 0, 0)], gid=solo)
    assert visits(D) == []
    # Someone with no town gets nothing.
    assert visits(E) == []
    # Signed out is refused, and the helper is not callable directly.
    sql("select pn_welfare()", fails="Not signed in")
    sql(f"select pn_low_since('{town}','{WEEK}','{B}','clean',now())", A, fails="permission denied")

    # A town still waiting on its Monday rollover shows no dogs.
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-15'$$")
    assert visits() == []


run_local(exercise)
print("welfare dogs: ok")
