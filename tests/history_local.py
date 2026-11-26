"""Run with python3 tests/history_local.py and PostgreSQL binaries on PATH."""
import json
from concurrent.futures import ThreadPoolExecutor

from local_postgres import MIGRATIONS, bootstrap, run_local

A, B, C, G, H = [f"00000000-0000-4000-8000-{i:012}" for i in range(1, 6)]


def exercise(env):
    sql = bootstrap(env)
    sql(next(MIGRATIONS.glob("*tomatoes.sql")).read_text())

    def day(d):
        sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{d}'$$")

    def page(user=A, before=None):
        arg = "'"+before+"'" if before else ""
        return json.loads(sql(f"select pn_history({arg})", user))

    def log(habit, done=True):
        return sql(f"select log_habit('{habit}',{str(done).lower()})", A)

    # Historical dates keep the 3am boundaries visible against the real DB clock.
    day("2024-03-04")
    sql(f"""
      insert into auth.users(id,email) values ('{A}','Ana'),('{B}','Bob'),('{C}','Cy');
      insert into groups(id,name,creator_id,current_week) values
        ('{G}','First','{A}',pn_today()),('{H}','Second','{C}',null);
      update profiles set group_id='{G}',look='{{}}' where id in ('{A}','{B}');
      update profiles set group_id='{H}' where id='{C}';
      insert into habits(user_id,name,starts_on) select id,'private habit '||n,pn_today()
        from profiles cross join generate_series(1,3) n;
      insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id,created_at)
        values ('{G}',pn_today(),pn_today(),'{A}','{B}','2024-03-04 14:00Z');
      insert into habit_logs(habit_id,user_id,day,created_at)
        select id,user_id,pn_today(),'2024-03-04 15:00Z' from habits
        where user_id in ('{A}','{C}') and name='private habit 1';
      update profiles set group_id='{H}' where id='{A}';
    """)
    sql(next(MIGRATIONS.glob("*history.sql")).read_text())
    sql(next(MIGRATIONS.glob("*history_actor.sql")).read_text())
    events = page(B)["events"]
    tasks = [e for e in events if e["kind"] == "task"]
    assert len(tasks) == 1 and tasks[0]["actor_name"] == "Former resident" and tasks[0]["actor_look"] is None
    assert page(C) == {"events": [], "nextCursor": None}
    sql(f"update profiles set group_id='{G}' where id='{A}'")
    habits = sql(f"select id from habits where user_id='{A}' order by name").splitlines()
    sql("select * from town_history", B, "permission denied")
    sql("set role anon; select pn_history()", fails="permission denied")
    sql("select pn_history_dirty(null,null)", B, "permission denied")
    sql("select pn_history('[]')", B, "Invalid history cursor")

    log(habits[0], False)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: log(habits[0]), range(4)))
    assert [e["actor_name"] for e in page(B)["events"] if e["kind"] == "task"] == ["Ana"]
    log(habits[1])
    sql("select buy_tomato('buy')", A)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: sql(f"select throw_tomato('{B}','hit')", A), range(4)))
    sql(f"select throw_tomato('{B}','skip')", A)
    throws = [e for e in page()["events"] if e["kind"] == "tomato"]
    assert len(throws) == 1 and (throws[0]["actor_name"], throws[0]["target_name"]) == ("Ana", "Bob")
    assert all(set(e) == {"id","kind","actor_id","actor_name","actor_look","target_name","occurred_at"} for e in page()["events"])
    assert "private habit" not in json.dumps(page())

    def dirty():
        return sql(f"select source_key from town_history where kind='dirty' and source_id='{B}' order by 1").splitlines()

    assert dirty() == ["2024-03-06"]  # Monday logged, Tuesday missed.
    day("2024-03-06")
    log(habits[0])
    assert dirty() == ["2024-03-06", "2024-03-08"]
    log(habits[0], False)
    assert dirty() == ["2024-03-06"]  # Never became clean, no repeat.
    day("2024-03-08")
    for habit in habits:
        log(habit)
    assert dirty() == ["2024-03-06", "2024-03-10"]
    assert sql("select occurred_at at time zone 'UTC' from town_history where source_key='2024-03-10' and kind='dirty'") == "2024-03-10 10:00:00"

    day("2024-03-11")
    sql(f"update profiles set leaving=true where id='{B}'")
    pairs = json.dumps([{"caretaker": A, "ward": A}])
    apply = f"set role service_role; select pn_apply_week('{G}',pn_today(),pn_today(),'{pairs}')"
    assert sql(apply) == "t" and sql(apply) == "f"
    assert page(B)["events"] == [] and dirty() == ["2024-03-06","2024-03-10"]
    assert sql("select count(*) from town_history where kind='dirty' and source_key='2024-03-11'") == "0"
    sql(f"delete from auth.users where id='{B}'")
    assert any(e["target_name"] == "Bob" for e in page()["events"])

    # An exact ten and an eleventh tied timestamp exercise both cursor branches.
    sql(f"""insert into town_history(group_id,kind,source_id,source_key,actor_name,occurred_at)
      select '{H}','task','{C}',i::text,'Cy','2024-03-04' from generate_series(1,10) i;
      insert into town_history(group_id,kind,source_id,source_key,actor_name,occurred_at)
      values ('{H}','dirty','{C}','future','Cy',now()+interval '1 day');""")
    assert len(page(C)["events"]) == 10 and page(C)["nextCursor"] is None
    sql(f"""insert into town_history(group_id,kind,source_id,source_key,actor_name,occurred_at)
      select '{H}','task','{C}',i::text,'Cy','2024-03-04' from generate_series(11,21) i""")
    first = page(C)
    second = page(C, first["nextCursor"])
    third = page(C, second["nextCursor"])
    assert [len(p["events"]) for p in (first,second,third)] == [10,10,1] and third["nextCursor"] is None
    rows = first["events"] + second["events"] + third["events"]
    assert len({e["id"] for e in rows}) == 21 and all(e["kind"] == "task" for e in rows)
    assert all(e["actor_name"] != "Cy" for e in page(A,first["nextCursor"])["events"])
    # A bus-stop or waiting-room check belongs to the town held at check time.
    outsider_habit = sql(f"select id from habits where user_id='{C}' order by name limit 1")
    sql(f"select log_habit('{outsider_habit}',true)", C)
    sql(f"update profiles set group_id='{G}',display_name='Renamed' where id='{C}'")
    assert sql(f"select actor_name from town_history where source_id='{outsider_habit}'") == "Cy"
    sql(f"select log_habit('{outsider_habit}',false)", C)
    assert sql(f"select count(*) from town_history where source_id='{outsider_habit}'") == "0"
    sql(f"select log_habit('{outsider_habit}',true)", C)
    sql(f"update profiles set group_id=null where id='{C}'; delete from auth.users where id='{C}'")
    assert sql(f"select actor_name from town_history where group_id='{G}' and source_id='{outsider_habit}'") == "Renamed"
    print("Local PostgreSQL history tests passed.")


if __name__ == "__main__":
    run_local(exercise)
