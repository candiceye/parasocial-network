"""History under the Clean and Fed rules.
Run with LC_ALL=en_US.UTF-8 python3 tests/history_local.py and PostgreSQL binaries on PATH."""
import json
from concurrent.futures import ThreadPoolExecutor

from local_postgres import bootstrap, migrate, run_local

A, B, C, G, H = [f"00000000-0000-4000-8000-{i:012}" for i in range(1, 6)]


def exercise(env):
    sql = bootstrap(env)
    migrate(sql, upto="08_sign_inventory.sql")  # historical habit-care event coverage
    from local_postgres import MIGRATIONS
    sql(next(MIGRATIONS.glob("*history_habit_names.sql")).read_text())  # the feed as it is today

    def day(d):
        sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{d}'$$")

    def page(user=A, before=None):
        arg = "'" + before + "'" if before else ""
        return json.loads(sql(f"select pn_history({arg})", user))

    def everything(user=A):
        out, cursor = [], None
        while True:
            p = page(user, cursor)
            out += p["events"]
            cursor = p["nextCursor"]
            if not cursor:
                return out

    def log(habit, user, improves=None):
        arg = "null" if improves is None else f"'{improves}'"
        return sql(f"select log_habit('{habit}',{arg})", user)

    def tasks(user=A):
        return [(e["actor_name"], e["target_name"], e["detail"]) for e in everything(user) if e["kind"] == "task"]

    # Historical dates keep the 3am boundaries visible against the real DB clock.
    day("2024-03-04")  # Monday
    sql(f"""
      insert into auth.users(id,email) values ('{A}','Ana'),('{B}','Bob'),('{C}','Cy');
      insert into groups(id,name,creator_id,current_week) values ('{G}','First','{A}',pn_today()),('{H}','Second','{C}',null);
      update profiles set group_id='{G}',look='{{}}' where id in ('{A}','{B}');
      update profiles set group_id='{H}',look='{{}}' where id='{C}';
      insert into habits(user_id,name,starts_on) select id,'private habit '||n,pn_today() from profiles cross join generate_series(1,6) n;
      insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id)
        values ('{G}',pn_today(),pn_today(),'{A}','{B}'), ('{G}',pn_today(),pn_today(),'{B}','{A}');
    """)
    ha = sql(f"select id from habits where user_id='{A}' order by name").splitlines()
    hb = sql(f"select id from habits where user_id='{B}' order by name").splitlines()
    hc = sql(f"select id from habits where user_id='{C}' order by name").splitlines()
    sql("select * from town_history", B, "permission denied")
    sql("set role anon; select pn_history()", fails="permission denied")
    sql("select pn_history('[]')", B, "Invalid history cursor")
    assert page(C) == {"events": [], "nextCursor": None}

    # A habit says which meter it raised, never which habit it was.
    log(ha[0], A)                                            # Bob is full: a BUX
    day("2024-03-05")
    log(ha[1], A, "fed")                                     # Bob is at 2/2: Ana chooses
    log(ha[2], A)                                            # Fed is full: goes to Clean
    log(hb[0], B, "clean")                                   # Bob looks after Ana
    log(hc[0], C)                                            # Cy is not in a ring: practice, in her own town
    assert tasks(B) == [("Bob", "Ana", "clean"), ("Ana", "Bob", "clean"), ("Ana", "Bob", "fed"), ("Ana", None, "bux")]
    assert tasks(C) == [("Cy", None, None)]
    events = page(B)["events"]
    assert all(set(e) == {"id", "kind", "actor_id", "actor_name", "actor_look", "target_name", "detail", "occurred_at", "habit_name"} for e in events)
    # The feed names the habit that was checked, for people in that town (who can already see each other's habits).
    assert all(e["habit_name"].startswith("private habit") for e in page(A)["events"] if e["kind"] == "task")
    assert all(e["actor_name"] == "Cy" for e in page(C)["events"])   # and never another town's
    assert all(e["actor_id"] == A for e in events if e["actor_name"] == "Ana")

    # Habits are permanent, and a retried check is not a second event.
    for _ in range(3):
        log(ha[2], A)
    assert len(tasks(A)) == 4

    # An undo is its own event, keeps the check it undid, and names the habit like a check does.
    sql(f"select undo_habit('{ha[1]}')", A)
    sql(f"select undo_habit('{ha[1]}')", A)                  # a second undo adds nothing
    undone = [e for e in everything(B) if e["kind"] == "undo"]
    assert [(e["actor_name"], e["detail"], e["target_name"]) for e in undone] == [("Ana", "undo", None)]
    assert ("Ana", "Bob", "fed") in tasks(B)
    named = {e["kind"]: e["habit_name"] for e in everything(B) if e["kind"] in ("task", "undo")}
    assert set(named) == {"task", "undo"} and all(named.values()), named
    assert all(e["habit_name"] is None for e in everything(B) if e["kind"] not in ("task", "undo"))
    log(ha[1], A)                                            # checking again is fine and logs a fresh event
    assert tasks(B).count(("Ana", "Bob", "fed")) == 2

    # A drain that takes a meter to 1 or 0 is a "dirty" event stamped at the 3am boundary.
    day("2024-03-07")
    sql("set role service_role; select count(*) from pn_meter_events('2024-03-07')")
    dirty = [(e["actor_name"], e["detail"]) for e in everything(A) if e["kind"] == "dirty"]
    # Ana is Bob's ward's caretaker's ward: both characters drained since Tuesday. Cron was late, so it caught up.
    assert sorted(dirty) == [("Ana", "clean1"), ("Ana", "fed0"), ("Ana", "fed1"), ("Bob", "clean1"), ("Bob", "fed1")]
    assert sql(f"select occurred_at at time zone 'America/Los_Angeles' from town_history where source_id='{B}' and source_key='2024-03-07:fed'") == "2024-03-07 03:00:00"
    assert sql(f"select occurred_at at time zone 'America/Los_Angeles' from town_history where source_id='{A}' and source_key='2024-03-06:fed'") == "2024-03-06 03:00:00"
    sql("set role service_role; select count(*) from pn_meter_events('2024-03-07')")
    assert sql("select count(*) from town_history where kind='dirty'") == "5"          # asking again adds nothing

    # A tomato is an event too.
    sql("insert into tomato_receipts(actor_id,request_id,action) values ('%s','fund','buy'),('%s','fund2','buy')" % (A, A))
    sql(f"select throw_tomato('{B}','hit')", A)
    throws = [e for e in page()["events"] if e["kind"] == "tomato"]
    assert len(throws) == 1 and (throws[0]["actor_name"], throws[0]["target_name"]) == ("Ana", "Bob")

    # Leaving the town or deleting an account keeps its elapsed history.
    day("2024-03-08")
    sql(f"delete from auth.users where id='{B}'")
    assert any(e["target_name"] == "Bob" for e in page()["events"])

    # Cy already has one event, so nine more make an exact ten, and eleven more tie at one timestamp.
    # An exact ten and an eleventh tied timestamp exercise both cursor branches. Future events stay hidden.
    sql(f"""insert into town_history(group_id,kind,source_id,source_key,actor_name,occurred_at)
      select '{H}','task','{C}',i::text,'Cy','2024-03-04' from generate_series(1,9) i;
      insert into town_history(group_id,kind,source_id,source_key,actor_name,occurred_at)
      values ('{H}','dirty','{C}','future','Cy',now()+interval '1 day');""")
    assert len(page(C)["events"]) == 10 and page(C)["nextCursor"] is None
    sql(f"""insert into town_history(group_id,kind,source_id,source_key,actor_name,occurred_at)
      select '{H}','task','{C}',i::text,'Cy','2024-03-04' from generate_series(10,20) i""")
    first = page(C)
    second = page(C, first["nextCursor"])
    third = page(C, second["nextCursor"])
    assert [len(p["events"]) for p in (first, second, third)] == [10, 10, 1] and third["nextCursor"] is None
    rows = first["events"] + second["events"] + third["events"]
    assert len({e["id"] for e in rows}) == 21 and all(e["kind"] == "task" for e in rows)
    assert all(e["actor_name"] != "Cy" for e in page(A, first["nextCursor"])["events"])   # another town's cursor shows nothing of ours

    # A check made while waiting belongs to the town held at that moment, even after a rename or a move.
    sql(f"update profiles set group_id='{G}',display_name='Renamed' where id='{C}'")
    assert sql(f"select actor_name from town_history where source_id='{hc[0]}'") == "Cy"
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: log(hc[1], C), range(4)))
    assert sql(f"select count(*) from town_history where source_id='{hc[1]}'") == "1"
    print("Local PostgreSQL history tests passed.")


if __name__ == "__main__":
    run_local(exercise)
