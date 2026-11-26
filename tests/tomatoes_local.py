"""Run with python3 tests/tomatoes_local.py and PostgreSQL binaries on PATH."""
import json
from concurrent.futures import ThreadPoolExecutor
from local_postgres import MIGRATIONS, bootstrap, run_local

A, B, C, G = [f"00000000-0000-4000-8000-{i:012}" for i in range(1, 5)]


def exercise(env):
    sql = bootstrap(env)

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

    def log(habit, done=True):
        return f"select log_habit('{habit}', {str(done).lower()})"

    sql(f"""
      create or replace function pn_today() returns date language sql stable as $$select date '2026-11-25'$$;
      insert into auth.users(id,email) values ('{A}','ana'),('{B}','bob'),('{C}','cat');
      insert into groups(id,name,creator_id,current_week,started_on)
        values ('{G}','Town','{A}','2026-11-23','2026-11-25');
      update profiles set group_id='{G}', look='{{}}' where id in ('{A}','{B}');
      insert into habits(user_id,name,starts_on,position)
        select id, 'habit' || i, pn_today()-3, i from profiles cross join generate_series(1,3) i;
      insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id)
        values ('{G}','2026-11-23',pn_today(),'{A}','{B}'),
               ('{G}','2026-11-23',pn_today()-1,'{B}','{A}');
    """)
    ah = sql(f"select id from habits where user_id='{A}' order by position").splitlines()
    bh = sql(f"select id from habits where user_id='{B}' order by position").splitlines()
    for habit in ah[:2]:
        sql(log(habit), A)
    sql(next(MIGRATIONS.glob("*tomatoes.sql")).read_text())
    assert inventory(A) == 0 and member(B, A)["dollars"] == 2
    assert all("tomatoes" not in m for m in town(B)["members"])
    assert not town(C)["members"]
    for table in ["tomato_receipts", "tomato_hits"]:
        sql(f"select * from {table}", A, "permission denied")
    sql("select pn_tomatoes(null)", B, "permission denied")
    sql("set role anon; select buy_tomato('x')", fails="permission denied")
    sql(toss(B, "empty"), A, "need a tomato")
    sql(toss(C, "outside"), A, "another member")
    sql(toss(A, "self"), A, "another member")
    sql("select throw_tomato(null,'bad')", A, "Choose a target")

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: sql(buy("same"), A), range(4)))
        assert inventory(A) == 1 and member(B, A)["dollars"] == 0
        sql(buy("another"), A, "need 2 BUX")
        sql(toss(B, "same"), A, "already used")
        keys = ["race1", "race2"]
        hits = list(pool.map(lambda key: sql(toss(B, key), A), keys))
        assert sorted(hits) == ["f", "t"] and inventory(A) == 0

    assert member(A, B)["tomatoed"]
    sql(log(ah[2]), A)
    assert member(A, B)["tomatoed"]  # The caretaker logging does not wash Bob.
    sql(log(ah[2]), B, "not active")
    wash = json.loads(sql(log(bh[0]), B))
    assert wash["ward"] == A and (wash["bars_before"], wash["bars"]) == (1, 0)
    assert not member(A, B)["tomatoed"]
    for key, result in zip(keys, hits):
        assert sql(toss(B, key), A) == result
    assert not member(A, B)["tomatoed"]
    sql(log(bh[1]), B)
    sql(log(bh[1], False), B)
    assert not member(A, B)["tomatoed"]
    for _ in range(2):
        sql(log(bh[0], False), B)
    assert member(A, B)["tomatoed"]
    sql(log(bh[0]), B)

    # Undoing an earning after buying preserves the debit, including across weeks.
    undo = json.loads(sql(log(ah[2], False), A))
    assert (undo["dollars_before"], undo["dollars"]) == (1, 0)
    sql(log(ah[1], False), A)
    assert member(B, A)["dollars"] == -1
    sql(buy("overdraw"), A, "need 2 BUX")
    sql(log(ah[1]), A)
    sql(log(ah[2]), A)

    # Existing pairs roll forward through the real service RPC.
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-11-30'$$")
    pairs = json.dumps([{"caretaker": A, "ward": B}, {"caretaker": B, "ward": A}])
    start = f"set role service_role; select pn_apply_week('{G}',pn_today(),pn_today(),'{pairs}')"
    assert sql(start) == "t" and sql(start) == "f"
    assert member(B, A)["dollars"] == 1
    sql(log(ah[0]), A)
    sql(buy("newweek"), A)
    sql(log(bh[0]), B)
    sql(toss(B, "newhit"), A)
    assert not json.loads(sql(log(bh[0]), B))["changed"] and member(A, B)["tomatoed"]
    sql(log(bh[1]), B)
    assert not member(A, B)["tomatoed"]
    sql(log(ah[1]), A)
    sql(log(ah[2]), A)
    with ThreadPoolExecutor(max_workers=2) as pool:
        # Two distinct requests compete for the last 2 BUX.
        def try_buy(key):
            try:
                sql(buy(key), A)
                return True
            except AssertionError as err:
                assert "need 2 BUX" in str(err)
                return False
        assert sorted(pool.map(try_buy, ["last1", "last2"])) == [False, True]
        assert inventory(A) == 1 and member(B, A)["dollars"] == 0

        # Race a throw against the undo of the previous hit's washing check.
        # Whichever locks first, only one tomato is visible afterward.
        hit = pool.submit(sql, toss(B, "vsundo"), A)
        undo = pool.submit(sql, log(bh[1], False), B)
        result = hit.result()
        assert json.loads(undo.result())["changed"]
        assert member(A, B)["tomatoed"] and inventory(A) == int(result == "f")
        assert sql(toss(B, "vsundo"), A) == result

    # Carry both an active hit and an unthrown tomato to another Monday.
    sql(log(bh[1]), B)
    sql(log(bh[2]), B)
    sql(buy("keep"), B)
    assert sql(toss(A, "atAna"), B) == "t"
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-07'$$")
    assert sql(start) == "t" and member(B, A)["tomatoed"]
    sql(log(ah[0]), A)
    assert not member(B, A)["tomatoed"]
    before = inventory(A)
    sql(log(ah[1]), A)
    sql(buy("carry"), A)
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-14'$$")
    assert sql(start) == "t" and inventory(A) == before + 1
    print("Local PostgreSQL tomato tests passed.")


if __name__ == "__main__":
    run_local(exercise)
