"""BUX are earned in a town only after it starts; everyone begins with the day's 1 BUX check-in."""
import json
from local_postgres import bootstrap, migrate, run_local

USERS = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 5)]
A, B, C, D = USERS
DAY, WEEK = '2026-12-10', '2026-12-07'


def exercise(env):
    sql = bootstrap(env)
    migrate(sql)
    sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{DAY}'$$")
    for i, uid in enumerate(USERS):
        sql(f"insert into auth.users(id,email) values('{uid}','person{i}')")
        sql("select set_initial_habits(array['Walk','Read'])", uid)
        sql(f"update profiles set look='{{}}' where id='{uid}'")
    old = sql("select create_group('Old')", A)
    new = sql("select create_group('New')", B)
    def join(uid, gid):
        code = sql(f"select invite_code from groups where id='{gid}'")
        sql(f"select join_group('{code}')", uid)
    def start(gid, people):
        pairs = json.dumps([{'caretaker': p, 'ward': people[(i + 1) % len(people)]} for i, p in enumerate(people)])
        sql(f"select pn_apply_week('{gid}','{WEEK}','{DAY}','{pairs}')")
    def bal(gid, uid):
        return int(sql(f"select balance from town_wallets where user_id='{uid}' and group_id='{gid}'"))
    join(D, old); join(A, new); join(C, new)
    start(old, [A, D])
    sql(f"update town_wallets set balance=0 where group_id='{old}'")
    # Left over from before this rule: B stockpiled in the waiting room.
    sql(f"update town_wallets set balance=7, food=2 where group_id='{new}' and user_id='{B}'")
    h1, h2 = sql(f"select id from habits where user_id='{A}' order by position").splitlines()
    # A checks in and checks a habit: the started town pays, the waiting room does not.
    r = json.loads(sql(f"select daily_check_in('{A}','{DAY}','00000000-0000-4000-9000-000000000001')", A))
    assert r['awarded'] is True
    sql(f"select log_habit('{h1}',null::text)", A)
    assert bal(old, A) == 2 and bal(new, A) == 0, (bal(old, A), bal(new, A))
    # Undo only charges the town that paid.
    sql(f"select undo_habit('{h1}')", A)
    assert bal(old, A) == 1 and bal(new, A) == 0, (bal(old, A), bal(new, A))
    # C is only in a waiting room: nothing is earned or held for later.
    c1 = sql(f"select id from habits where user_id='{C}' order by position").splitlines()[0]
    sql(f"select log_habit('{c1}',null::text)", C)
    assert bal(new, C) == 0
    assert sql(f"select count(*) from unassigned_wallets where user_id='{C}' and balance<>0") == '0'
    # Start: wallets are emptied, and people who already checked in today get that 1 BUX.
    start(new, [A, B, C])
    assert (bal(new, A), bal(new, B), bal(new, C)) == (1, 0, 0), (bal(new, A), bal(new, B), bal(new, C))
    assert sql(f"select food from town_wallets where user_id='{B}' and group_id='{new}'") == '0'
    assert bal(old, A) == 1
    # B opens the app after Start and gets the same 1 BUX. Habits now pay in both towns.
    sql(f"select daily_check_in('{B}','{DAY}','00000000-0000-4000-9000-000000000002')", B)
    assert bal(new, B) == 1
    sql(f"select log_habit('{h2}',null::text)", A)
    assert bal(old, A) == 2 and bal(new, A) == 2
    # A later week does not reset anything.
    sql(f"update groups set current_week=current_week where id='{new}'")
    assert bal(new, A) == 2


run_local(exercise)
print("earn after start: ok")
