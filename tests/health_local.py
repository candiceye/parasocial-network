"""Clean and Fed meters against a throwaway PostgreSQL.
Run: LC_ALL=en_US.UTF-8 python3 tests/health_local.py
Needs PostgreSQL binaries on PATH and node_modules/.bin/tsx (for the TypeScript parity table)."""
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from local_postgres import bootstrap, migrate, run_local

ROOT = Path(__file__).resolve().parents[1]
A, B, C, D, E, F, G, H = [f"00000000-0000-4000-8000-{i:012}" for i in range(1, 9)]
HIST_KEYS = {"id", "kind", "actor_id", "actor_name", "actor_look", "target_name", "detail", "occurred_at"}


def exercise(env):
    sql = bootstrap(env)
    migrate(sql, upto="08_sign_inventory.sql")  # historical rule and undo parity

    def day(d):
        sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{d}'$$")

    def town(user):
        return json.loads(sql("select pn_town()", user))

    def member(user, target):
        return next(m for m in town(user)["members"] if m["id"] == target)

    def meters(target, viewer=A):
        m = member(viewer, target)
        return (m["clean"], m["fed"], m["tomatoed"])

    def stored(target):
        row = sql(f"select clean,fed,splatted,drained_through from ward_state where ward_id='{target}' order by week_start desc limit 1").split("|")
        return (int(row[0]), int(row[1]), row[2] == "t", row[3])

    def log(habit, user, improves=None):
        arg = "null" if improves is None else f"'{improves}'"
        return json.loads(sql(f"select log_habit('{habit}',{arg})", user))

    def toss(user, target, key):
        return sql(f"select throw_tomato('{target}','{key}')", user)

    def tomatoes(user):
        return town(user)["me"]["tomatoes"]

    def events(d):
        out = sql(f"set role service_role; select ward_id,caretaker_id,meter,level from pn_meter_events('{d}')")
        return sorted(tuple(line.split("|")) for line in out.splitlines() if "|" in line)

    def history(user=A):
        pages, cursor = [], None
        while True:
            arg = "'" + cursor.replace("'", "''") + "'" if cursor else ""
            page = json.loads(sql(f"select pn_history({arg})", user))
            pages += page["events"]
            cursor = page["nextCursor"]
            if not cursor:
                return pages

    # --- A looks after B, B after C, C after A. D waits at the bus stop. E is alone in another town.
    day("2024-03-04")  # Monday
    sql(f"""
      insert into auth.users(id,email) values ('{A}','ana'),('{B}','bob'),('{C}','cat'),('{D}','dan'),('{E}','eve'),('{F}','fay');
      insert into groups(id,name,creator_id,current_week,started_on) values ('{G}','Town','{A}',pn_today(),pn_today());
      insert into groups(id,name,creator_id) values ('{H}','Other','{E}');
      update profiles set group_id='{G}', look='{{}}', display_name=initcap(split_part((select email from auth.users u where u.id=profiles.id),'@',1)) where id in ('{A}','{B}','{C}','{D}');
      update profiles set group_id='{H}', look='{{}}', display_name='Eve' where id='{E}';
      insert into habits(user_id,name,starts_on,position)
        select id, 'secret habit ' || i, pn_today() - 3, i from profiles cross join generate_series(1,6) i;
      insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values
        ('{G}',pn_today(),pn_today(),'{A}','{B}'),('{G}',pn_today(),pn_today(),'{B}','{C}'),('{G}',pn_today(),pn_today(),'{C}','{A}');
    """)
    hab = {u: sql(f"select id from habits where user_id='{u}' order by position").splitlines() for u in (A, B, C, D, E)}
    # Fund tomatoes with old style earnings: Ana 6 BUX, Bob 2 BUX (logged on Monday so Tuesday's habits stay free).
    sql(f"""insert into habit_logs(habit_id,user_id,day,bux) select id,user_id,date '2024-03-04',1 from habits
            where user_id='{A}' or (user_id='{B}' and position <= 2)""")
    assert member(A, A)["dollars"] == 6 and member(B, B)["dollars"] == 2
    assert member(A, B)["dollars"] is None

    # === Start: ring is 3/3, bus stop has no meters, other towns see nothing ===
    for who in (A, B, C):
        assert meters(who) == (3, 3, False)
    assert meters(D) == (None, None, False) and "bars" not in member(A, B)
    assert [m["id"] for m in town(E)["members"]] == [E]
    assert stored(B)[:3] == (3, 3, False)

    # === Tuesday: the first drain. Monday was a full shiny day. ===
    day("2024-03-05")
    assert meters(B) == (2, 2, False) and stored(B)[:3] == (3, 3, False)      # reads compute, they never write
    sql(f"select log_habit('{hab[A][0]}')", A, "Pick Feed or Clean")
    sql(f"select log_habit('{hab[A][0]}','soup')", A, "Choose Feed or Clean")
    sql(f"select log_habit('{hab[D][0]}','fed')", D)                           # no ward: practice, choice ignored
    r = log(hab[A][0], A, "fed")
    assert (r["improved"], r["auto"], r["fed_before"], r["fed"], r["clean"], r["ward"]) == ("fed", False, 2, 3, 2, B)
    assert meters(B) == (2, 3, False) and stored(B) == (2, 3, False, "2024-03-05")
    sql(f"select log_habit('{hab[A][1]}','fed')", A, "already full")           # one meter full: goes to the other one
    r = log(hab[A][1], A)
    assert (r["improved"], r["auto"], r["clean_before"], r["clean"]) == ("clean", True, 2, 3)
    assert r["dollars"] == r["dollars_before"] == 6
    sql(f"select log_habit('{hab[A][2]}','clean')", A, "already full")         # both full: a BUX, no choice allowed
    r = log(hab[A][2], A)
    assert r["improved"] is None and (r["dollars_before"], r["dollars"]) == (6, 7) and meters(B) == (3, 3, False)
    r = log(hab[A][2], A)                                                      # same habit twice in a day
    assert r["changed"] is False and member(A, A)["dollars"] == 7
    assert sql(f"select count(*) from habit_logs where user_id='{A}' and day='2024-03-05' and improves='fed'") == "1"
    assert sql(f"select count(*) from habit_logs where user_id='{A}' and day='2024-03-05' and bux=1") == "1"

    # === The old way to undo is gone. Undo is its own call (tested below) ===
    sql(f"select log_habit('{hab[A][2]}', false)", A, "Update the app to undo")
    sql(f"select log_habit('{hab[A][2]}', true::boolean)", A)                  # the old signature may still only check
    sql(f"select log_habit('{hab[B][0]}', true::boolean)", B, "Update the app")  # and says so when a choice is needed
    sql("delete from habit_logs", A, "permission denied")
    sql(f"delete from habit_logs where user_id='{A}'", fails="can only be removed with Undo")
    assert sql(f"select count(*) from habit_logs where user_id='{A}' and day='2024-03-05'") == "3"

    # === Practice at the bus stop earns and changes nothing ===
    assert log(hab[D][1], D) == {"changed": True, "ward": None}
    assert member(D, D)["dollars"] == 0 and meters(D) == (None, None, False)

    # === Tomatoes ===
    sql("select buy_tomato('a1')", A)
    assert tomatoes(A) == 1 and member(A, A)["dollars"] == 5
    sql(f"select throw_tomato(null,'x')", A, "Choose a target")
    sql(f"select throw_tomato('{A}','self')", A, "another member")
    sql(f"select throw_tomato('{E}','abroad')", A, "another member")
    sql(f"select throw_tomato('{D}','waiting')", A, "bus stop")
    assert toss(A, B, "hit1") == "t" and tomatoes(A) == 0
    assert meters(B) == (2, 3, True)                                           # Clean down one, splat
    assert toss(A, B, "hit1") == "t" and tomatoes(A) == 0                      # retry of the same request
    assert toss(A, B, "hit2") == "f" and tomatoes(A) == 0                      # already splatted: false, nothing spent
    assert toss(A, B, "hit2") == "f"
    assert sql("select count(*) from tomato_receipts where action='throw'") == "1"
    r = log(hab[A][3], A)                                                      # Clean is the free meter: auto clean, washes off
    assert (r["improved"], r["splat_cleared"], r["clean"]) == ("clean", True, 3) and meters(B) == (3, 3, False)
    # Feeding never removes a splat. Cleaning does.
    sql("select buy_tomato('a2')", A)
    assert toss(A, C, "hit3") == "t" and meters(C) == (1, 2, True)
    r = log(hab[B][1], B, "fed")
    assert (r["fed"], r["splat_cleared"]) == (3, False) and meters(C) == (1, 3, True)
    r = log(hab[B][2], B)
    assert (r["improved"], r["splat_cleared"]) == ("clean", True) and meters(C) == (2, 3, False)
    assert sql(f"select count(*) from ward_state where splatted and clean = 3") == "0"
    sql(f"update ward_state set splatted = true, clean = 3 where ward_id='{C}'", fails="violates check constraint")

    # === Wednesday: owed drains, once per transition ===
    day("2024-03-06")
    assert events("2024-03-06") == [(A, C, "clean", "1"), (A, C, "fed", "1"), (C, B, "clean", "1")]
    assert events("2024-03-06") == [(A, C, "clean", "1"), (A, C, "fed", "1"), (C, B, "clean", "1")]   # idempotent
    assert stored(A) == (1, 1, False, "2024-03-06") and stored(B)[:3] == (2, 2, False) and stored(C)[:3] == (1, 2, False)
    dirty = [e for e in history() if e["kind"] == "dirty"]
    assert sorted((e["actor_name"], e["detail"]) for e in dirty) == [("Ana", "clean1"), ("Ana", "fed1"), ("Cat", "clean1")]
    sql("select buy_tomato('b1')", B)
    assert toss(B, C, "hit4") == "t" and meters(C) == (0, 2, True)             # Clean 1 -> 0 with a splat

    # === Thursday ===
    day("2024-03-07")
    assert events("2024-03-07") == [(A, C, "clean", "0"), (A, C, "fed", "0"), (B, A, "clean", "1"), (B, A, "fed", "1"), (C, B, "fed", "1")]
    assert meters(C) == (0, 1, True)
    assert toss(A, C, "hit5") == "f"                                           # splatted at Clean 0: nothing happens
    assert meters(A) == (0, 0, False) and tomatoes(A) == 0
    sql("select buy_tomato('a3')", A)
    assert tomatoes(A) == 1
    sql(f"select throw_tomato('{A}','hit6')", B, "already at 0")               # Ana is at Clean 0 and not splatted
    sql(f"update ward_state set splatted=false where ward_id='{C}'")           # (setup only) Cat at Clean 0 with no splat
    sql(f"select throw_tomato('{C}','hit7')", A, "already at 0")
    assert tomatoes(A) == 1 and meters(C) == (0, 1, False)
    sql(f"update ward_state set splatted=true where ward_id='{C}'")
    sql(f"select throw_tomato('{B}','hit8')", C, "need a tomato")

    # === Cron misses Friday, catches up Saturday ===
    day("2024-03-09")
    assert events("2024-03-09") == []
    friday = [e for e in history() if e["kind"] == "dirty" and e["detail"] in ("clean0", "fed0")]
    assert sorted((e["actor_name"], e["detail"]) for e in friday) == [("Ana", "clean0"), ("Ana", "fed0"), ("Bob", "clean0"), ("Bob", "fed0"), ("Cat", "fed0")]
    assert sql("select count(*) from meter_events where boundary='2024-03-08'") == "3"
    assert sql(f"select occurred_at at time zone 'America/Los_Angeles' from town_history where source_key='2024-03-08:fed' and actor_name='Bob'") == "2024-03-08 03:00:00"
    # Sunday, then Monday before the new ring exists: nothing drains past the week or below 0.
    day("2024-03-11")
    assert meters(B) == (0, 0, False) and meters(C) == (0, 0, True)

    # === Monday: new ring, everyone fresh, splats gone, old week untouched ===
    pairs = json.dumps([{"caretaker": A, "ward": B}, {"caretaker": B, "ward": A}, {"caretaker": C, "ward": D}, {"caretaker": D, "ward": C}])
    apply = f"set role service_role; select pn_apply_week('{G}','2024-03-11','2024-03-11','{pairs}')"
    assert sql(apply) == "t" and sql(apply) == "f"
    for who in (A, B, C, D):
        assert meters(who) == (3, 3, False), who
    assert sql(f"select count(*) from ward_state where ward_id='{C}'") == "2"
    assert sql(f"select clean::text || fed::text || splatted::text from ward_state where ward_id='{C}' and week_start='2024-03-04'") == "00true"
    day("2024-03-12")
    assert meters(D) == (2, 2, False)

    # === History speaks the new rules and never names a habit ===
    events_now = history()
    assert all(set(e) == HIST_KEYS for e in events_now)
    assert "secret habit" not in json.dumps(events_now)
    tasks = [(e["actor_name"], e["target_name"], e["detail"]) for e in events_now if e["kind"] == "task"]
    assert ("Ana", "Bob", "fed") in tasks and ("Ana", "Bob", "clean") in tasks and ("Ana", None, "bux") in tasks
    assert ("Dan", None, None) in tasks                                        # practice
    assert any(e["kind"] == "tomato" for e in events_now)
    assert [e["actor_name"] for e in history(E)] == []                         # another town sees none of it

    # === Start mid-week, and a late Monday ring: the first drain is always the boundary after the ring exists ===
    day("2024-03-20")  # Wednesday
    start = json.dumps([{"caretaker": E, "ward": E}])
    assert sql(f"set role service_role; select pn_apply_week('{H}','2024-03-18','2024-03-20','{start}')") == "t"
    assert meters(E, E) == (3, 3, False)
    r = log(hab[E][0], E)
    assert (r["improved"], r["auto"]) == (None, True) and r["dollars"] == 1    # both full: BUX
    day("2024-03-21")
    assert meters(E, E) == (2, 2, False)
    r = log(hab[E][1], E, "clean")
    assert (r["improved"], r["clean"], r["fed"]) == ("clean", 3, 2)
    assert [(e["actor_name"], e["target_name"], e["detail"]) for e in history(E) if e["kind"] == "task"][:1] == [("Eve", None, "clean")]
    late = json.dumps([{"caretaker": A, "ward": A}, {"caretaker": B, "ward": C}, {"caretaker": C, "ward": D}, {"caretaker": D, "ward": B}])
    day("2024-03-20")
    assert sql(f"set role service_role; select pn_apply_week('{G}','2024-03-18','2024-03-18','{late}')") == "t"
    assert meters(A) == (3, 3, False)                                          # applied Wednesday: fresh on Wednesday
    day("2024-03-21")
    assert meters(A) == (2, 2, False)
    r = log(hab[A][0], A, "fed")
    assert r["ward"] == A
    r = log(hab[A][1], A)
    assert r["improved"] == "clean"

    # === Privacy: nobody reads the tables, and cron-only functions stay cron-only ===
    sql("select * from ward_state", A, "permission denied")
    sql("select * from meter_events", A, "permission denied")
    sql(f"select pn_meter_events('2024-03-21')", A, "permission denied")
    sql(f"select pn_catch_up('{G}','2024-03-18','{A}','2024-03-21')", A, "permission denied")
    sql("set role anon; select pn_town()", fails="permission denied")
    sql("set role anon; select log_habit(null::uuid, null::text)", fails="permission denied")

    # === Concurrency: the same person racing habits, and a tomato racing a clean ===
    day("2024-03-22")
    sql(f"update ward_state set clean=1, fed=1, splatted=false, drained_through='2024-03-22' where ward_id='{B}' and week_start='2024-03-18'")
    caretaker = sql(f"select caretaker_id from assignments where ward_id='{B}' and week_start='2024-03-18'")
    habs = sql(f"select id from habits where user_id='{caretaker}' order by position").splitlines()

    def try_log(habit):
        try:
            return log(habit, caretaker, "fed")["changed"]
        except AssertionError as err:
            assert "already full" in str(err)
            return False
    with ThreadPoolExecutor(max_workers=4) as pool:
        outcomes = list(pool.map(try_log, habs[:4]))
    assert sorted(outcomes) == [False, False, True, True] and meters(B, caretaker) == (1, 3, False)
    # A tomato racing a clean habit never leaves a splat at Clean 3 (the table constraint would refuse it).
    thrower = next(u for u in (A, C, D) if u not in (caretaker, B))
    for round_ in range(6):
        sql(f"update ward_state set clean=2, fed=2, splatted=false where ward_id='{B}' and week_start='2024-03-18'")
        sql(f"insert into tomato_receipts(actor_id,request_id,action) values ('{thrower}','free{round_}','buy')")
        with ThreadPoolExecutor(max_workers=2) as pool:
            hit = pool.submit(lambda r=round_: sql(f"select throw_tomato('{B}','race{r}')", thrower))
            fix = pool.submit(lambda r=round_: log(habs[4 + r % 2], caretaker, "clean") if r < 2 else log(habs[r % 4], caretaker, "clean"))
            for f in (hit, fix):
                try:
                    f.result()
                except AssertionError as err:
                    assert "violates" not in str(err) and "deadlock" not in str(err), err
        c, _, splat = stored(B)[:3]
        assert not (splat and c == 3)

    # === Undo: 1 BUX, takes the point back, and the balance may go negative ===
    day("2024-03-23")
    wk = "'2024-03-18'"
    def setward(who, clean, fed, splat="false"):
        sql(f"update ward_state set clean={clean}, fed={fed}, splatted={splat}, drained_through='2024-03-23' where ward_id='{who}' and week_start={wk}")

    def undo(habit, user, on_day=None):
        arg = "" if on_day is None else f",'{on_day}'"
        return json.loads(sql(f"select undo_habit('{habit}'{arg})", user))

    def bank(who):
        return member(who, who)["dollars"]

    def logged(habit):
        return int(sql(f"select count(*) from habit_logs where habit_id='{habit}' and day='2024-03-23'"))
    # In this week's ring B looks after C.
    assert sql(f"select ward_id from assignments where caretaker_id='{B}' and week_start={wk}") == C
    setward(C, 1, 1)
    start = bank(B)
    r = log(hab[B][0], B, "fed")
    assert meters(C, B) == (1, 2, False) and bank(B) == start
    r = undo(hab[B][0], B)
    assert (r["changed"], r["improved"], r["fed_before"], r["fed"], r["dollars_before"], r["dollars"]) == (True, "fed", 2, 1, start, start - 1)
    assert meters(C, B) == (1, 1, False) and logged(hab[B][0]) == 0 and bank(B) == start - 1
    assert sql(f"select count(*) from bux_ledger where user_id='{B}' and delta=-1") == "1"
    assert undo(hab[B][0], B) == {"changed": False} and bank(B) == start - 1          # a second undo does nothing and charges nothing
    assert sql(f"select count(*) from bux_ledger where user_id='{B}'") == "1"
    r = log(hab[B][0], B, "fed")                                                      # it can be checked again
    assert r["changed"] and meters(C, B) == (1, 2, False)
    kinds = [(e["kind"], e["detail"]) for e in history(B) if e["actor_name"] == "Bob" and e["kind"] in ("task", "undo")][:3]
    assert kinds == [("task", "fed"), ("undo", "undo"), ("task", "fed")], kinds        # check, undo, check again
    assert "secret habit" not in json.dumps(history(B))

    # An earned BUX goes away with its log, and the fee is charged on top.
    setward(C, 3, 3)
    start = bank(B)
    r = log(hab[B][1], B)
    assert r["improved"] is None and bank(B) == start + 1
    r = undo(hab[B][1], B)
    assert (r["improved"], r["bux_refunded"], r["dollars_before"], r["dollars"]) == (None, 1, start + 1, start - 1) and meters(C, B) == (3, 3, False)

    # A meter never goes below 0, and an undo never brings a splat back.
    setward(C, 0, 2)
    log(hab[B][2], B, "clean")
    setward(C, 0, 2)                                                                  # (a drain took the point away already)
    r = undo(hab[B][2], B)
    assert (r["clean_before"], r["clean"]) == (0, 0)
    setward(C, 2, 2, "true")
    r = log(hab[B][3], B, "clean")
    assert r["splat_cleared"] and meters(C, B) == (3, 2, False)
    undo(hab[B][3], B)
    assert meters(C, B) == (2, 2, False)

    # Only the person who checked it can undo it, and only today.
    log(hab[B][4], B, "fed")
    sql(f"select undo_habit('{hab[B][4]}')", A, "not yours")
    assert logged(hab[B][4]) == 1
    sql(f"select undo_habit('{hab[B][4]}','2024-03-22')", B, "Only today")
    sql(f"delete from habit_logs where habit_id='{hab[B][4]}'", fails="can only be removed with Undo")
    sql("set role anon; select undo_habit(null::uuid)", fails="permission denied")
    sql("select * from bux_ledger", B, "permission denied")
    # Two undos at once: one wins, one fee.
    start = bank(B)
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(lambda _: undo(hab[B][4], B), range(3)))
    assert sorted(r["changed"] for r in results) == [False, False, True] and bank(B) == start - 1

    # The balance can go below zero and show that way, and buying a tomato needs enough BUX.
    for k in range(6):
        if bank(B) < 0:
            break
        log(hab[B][k % 5], B, "fed") if logged(hab[B][k % 5]) == 0 else None
        undo(hab[B][k % 5], B)
    assert bank(B) < 0 and member(A, B)["dollars"] is None
    sql("select buy_tomato('broke')", B, "need 2 BUX")
    # A lost response retried after a re-check must not charge or delete the new check.
    h = hab[B][0]
    undo(h, B)
    sql(f"update ward_state set clean=3,fed=2,splatted=false where ward_id='{C}'")
    log(h, B, "fed")
    version = sql(f"select created_at from habit_logs where habit_id='{h}' and day=pn_today()")
    request = "00000000-0000-4000-9000-000000000001"
    query = f"select undo_habit('{h}',pn_today(),'{request}','{version}')"
    result = json.loads(sql(query, B))
    after = bank(B)
    log(h, B, "fed")
    assert json.loads(sql(query, B)) == result and bank(B) == after
    assert sql(f"select count(*) from habit_logs where habit_id='{h}' and day=pn_today()") == "1"
    sql(query.replace(request, "00000000-0000-4000-9000-000000000002"), B, "This habit changed")
    assert any(e["kind"] == "undo" and e["actor_id"] == B for e in history(B))

    return sql, parity


def parity(sql):
    truth = json.loads(subprocess.run([str(ROOT / "node_modules/.bin/tsx"), str(ROOT / "tests/health-table.ts")],
                                      capture_output=True, text=True, check=True).stdout)

    def tup(out):
        a, b, d = out.split("|")
        return [int(a), int(b), d == "t"]

    for row in truth:
        c, f, s = row["state"]
        sp = "true" if s else "false"
        assert sql(f"select pn_habit_effect({c},{f})") == row["effect"], row["state"]
        for meter, expected in (("clean", row["after_clean"]), ("fed", row["after_fed"])):
            q = f"select new_clean,new_fed,new_splatted from pn_after_habit({c},{f},{sp},'{meter}')"
            if expected is None:
                sql(q, fails="already full")
            else:
                assert tup(sql(q)) == expected, (row["state"], meter)
        for days, expected in zip((1, 2, 3), row["drain"]):
            assert tup(sql(f"select new_clean,new_fed,new_splatted from pn_after_drain({c},{f},{sp},{days})")) == expected, (row["state"], days)
        for meter, expected in (("clean", row["undo_clean"]), ("fed", row["undo_fed"])):
            assert tup(sql(f"select new_clean,new_fed,new_splatted from pn_after_undo({c},{f},{sp},'{meter}')")) == expected, (row["state"], "undo", meter)
        assert (sql(f"select pn_can_throw({c},{sp})") == "t") == row["can_throw"], row["state"]
        q = f"select new_clean,new_fed,new_splatted from pn_after_throw({c},{f},{sp})"
        if row["after_throw"] is None:
            sql(q, fails="cannot be tomatoed")
        else:
            assert tup(sql(q)) == row["after_throw"], row["state"]
    return len(truth)


def main(env):
    sql, check = exercise(env)
    print(f"Parity checked on {check(sql)} states.")
    print("Local PostgreSQL meter tests passed.")


if __name__ == "__main__":
    run_local(main)
