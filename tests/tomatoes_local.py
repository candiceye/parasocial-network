"""Tomato purchases, throws and inventory under the Clean and Fed rules.
Run with LC_ALL=en_US.UTF-8 python3 tests/tomatoes_local.py and PostgreSQL binaries on PATH."""
import json
from concurrent.futures import ThreadPoolExecutor

from local_postgres import bootstrap, migrate, run_local

A, B, C, G = [f"00000000-0000-4000-8000-{i:012}" for i in range(1, 5)]


def exercise(env):
    sql = bootstrap(env)
    migrate(sql, upto="08_sign_inventory.sql")  # historical automatic habit-care behavior

    def day(d):
        sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{d}'$$")

    def town(user):
        return json.loads(sql("select pn_town()", user))

    def member(user, target):
        return next(m for m in town(user)["members"] if m["id"] == target)

    def inventory(user):
        return town(user)["me"]["tomatoes"]

    def buy(key):
        return f"select buy_tomato('{key}')"

    def toss(target, key):
        return f"select throw_tomato('{target}','{key}')"

    def log(habit, user, improves=None):
        arg = "null" if improves is None else f"'{improves}'"
        return json.loads(sql(f"select log_habit('{habit}',{arg})", user))

    day("2024-03-04")  # Monday: the ring exists, and the first drain is Tuesday 3am
    sql(f"""
      insert into auth.users(id,email) values ('{A}','ana'),('{B}','bob'),('{C}','cat');
      insert into groups(id,name,creator_id,current_week,started_on) values ('{G}','Town','{A}','2024-03-04','2024-03-04');
      update profiles set group_id='{G}', look='{{}}' where id in ('{A}','{B}');
      insert into habits(user_id,name,starts_on,position)
        select id, 'habit' || i, pn_today()-3, i from profiles cross join generate_series(1,6) i;
      insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id)
        values ('{G}','2024-03-04','2024-03-04','{A}','{B}'), ('{G}','2024-03-04','2024-03-04','{B}','{A}');
    """)
    day("2024-03-05")  # Tuesday
    ah = sql(f"select id from habits where user_id='{A}' order by position").splitlines()
    bh = sql(f"select id from habits where user_id='{B}' order by position").splitlines()

    # Both meters are low on Tuesday, so habits need a choice and earn nothing yet.
    assert (member(B, A)["clean"], member(B, A)["fed"]) == (2, 2) and member(A, A)["dollars"] == 0
    # Raise Bob to full, then Ana's next habits each earn 1 BUX.
    log(ah[0], A, "fed"); log(ah[1], A, "clean")
    assert member(B, B)["dollars"] == 0 and (member(A, B)["clean"], member(A, B)["fed"]) == (3, 3)
    for habit in ah[2:5]:
        assert log(habit, A)["dollars"] > 0
    assert member(A, A)["dollars"] == 3

    # Nothing in the tomato tables is readable or callable by the wrong people.
    assert inventory(A) == 0
    assert all("tomatoes" not in m for m in town(B)["members"])
    assert not town(C)["members"]
    for table in ["tomato_receipts", "ward_state"]:
        sql(f"select * from {table}", A, "permission denied")
    sql("select pn_tomatoes(null)", B, "permission denied")
    sql("set role anon; select buy_tomato('x')", fails="permission denied")
    sql(toss(B, "empty"), A, "need a tomato")
    sql(toss(C, "outside"), A, "another member")
    sql(toss(A, "self"), A, "another member")
    sql("select throw_tomato(null,'bad')", A, "Choose a target")

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: sql(buy("same"), A), range(4)))                # one request, one purchase
        assert inventory(A) == 1 and member(A, A)["dollars"] == 1
        sql(buy("another"), A, "need 2 BUX")
        sql(toss(B, "same"), A, "already used")
        keys = ["race1", "race2"]
        hits = list(pool.map(lambda key: sql(toss(B, key), A), keys))          # two requests, one tomato, one hit
        assert sorted(hits) == ["f", "t"] and inventory(A) == 0
    assert (member(A, B)["clean"], member(A, B)["tomatoed"]) == (2, True)
    for key, result in zip(keys, hits):
        assert sql(toss(B, key), A) == result                                  # retries answer the same way
    assert (member(A, B)["clean"], member(A, B)["tomatoed"]) == (2, True)

    # Bob's own habit does not wash himself. Ana, his caretaker, can.
    bob_before = (member(A, B)["clean"], member(A, B)["fed"])
    assert log(bh[0], B, "fed")["ward"] == A and member(A, B)["tomatoed"]
    assert (member(A, B)["clean"], member(A, B)["fed"]) == bob_before
    assert log(ah[5], A, "clean")["splat_cleared"] and not member(A, B)["tomatoed"]

    assert member(A, A)["dollars"] == 1
    # Undo takes back the BUX that habit earned and charges 1 more. The balance can go negative.
    undone = json.loads(sql(f"select undo_habit('{ah[4]}')", A))
    assert (undone["dollars_before"], undone["dollars"]) == (1, -1) and member(A, A)["dollars"] == -1
    sql(buy("broke"), A, "need 2 BUX")
    assert log(ah[4], A)["dollars"] == 0
    day("2024-03-06")
    # The balance carries across a Monday and the meters reset.
    sql(buy("keep"), B, "need 2 BUX")
    pairs = json.dumps([{"caretaker": A, "ward": B}, {"caretaker": B, "ward": A}])
    start = f"set role service_role; select pn_apply_week('{G}','2024-03-11','2024-03-11','{pairs}')"
    day("2024-03-11")
    assert sql(start) == "t" and sql(start) == "f"
    assert member(A, A)["dollars"] == 0 and (member(A, B)["clean"], member(A, B)["fed"], member(A, B)["tomatoed"]) == (3, 3, False)
    print("Local PostgreSQL tomato tests passed.")


if __name__ == "__main__":
    run_local(exercise)
