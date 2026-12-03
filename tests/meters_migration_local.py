"""Upgrading a database that already has bars, BUX, tomato hits and history.
Run: LC_ALL=en_US.UTF-8 python3 tests/meters_migration_local.py"""
import json
import random

from local_postgres import bootstrap, migrate, run_local

U = [f"00000000-0000-4000-8000-{i:012}" for i in range(1, 7)]
G, G2 = "00000000-0000-4000-9000-000000000001", "00000000-0000-4000-9000-000000000002"


def exercise(env):
    sql = bootstrap(env)
    migrate(sql, upto="history_actor.sql")               # the schema in production today
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2024-03-14'$$")
    rng = random.Random(7)
    ids = ",".join(f"('{u}','u{i}')" for i, u in enumerate(U))
    sql(f"""
      insert into auth.users(id,email) values {ids};
      insert into groups(id,name,creator_id,current_week,started_on) values ('{G}','Town','{U[0]}','2024-03-11','2024-03-04');
      insert into groups(id,name,creator_id,current_week,started_on) values ('{G2}','Quiet','{U[5]}','2024-03-11','2024-03-11');
      update profiles set group_id='{G}', look='{{}}', display_name='P' || right(id::text, 1) where id in ('{U[0]}','{U[1]}','{U[2]}','{U[3]}','{U[4]}');
      update profiles set group_id='{G2}', look='{{}}', display_name='Q' where id='{U[5]}';
      insert into habits(user_id,name,starts_on,position) select id, 'h' || i, date '2024-03-01', i from profiles cross join generate_series(1,3) i;
    """)
    ring = list(U[:5])
    for week, first in (("2024-03-04", "2024-03-04"), ("2024-03-11", "2024-03-11")):
        for i, u in enumerate(ring):
            w = ring[(i + 1) % 5]
            sql(f"insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id,created_at) values ('{G}','{week}','{first}','{u}','{w}','{week} 03:00Z')")
    sql(f"insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values ('{G2}','2024-03-11','2024-03-11','{U[5]}','{U[5]}')")
    # Logs on every day of both weeks, with random counts so bars come and go.
    for u in U:
        habits = sql(f"select id from habits where user_id='{u}' order by position").splitlines()
        for d in range(0, 11):
            day = f"2024-03-{4 + d:02d}"
            for habit in rng.sample(habits, rng.choice([0, 0, 1, 2, 3])):
                sql(f"insert into habit_logs(habit_id,user_id,day,created_at) values ('{habit}','{u}','{day}', timestamp '{day} 12:00' + interval '{rng.randint(0, 600)} minutes')")
    sql(f"""insert into tomato_receipts(actor_id,request_id,action) values ('{U[0]}','b1','buy'), ('{U[1]}','b2','buy');
            insert into tomato_hits(target_id) values ('{U[2]}');""")
    before = {u: int(sql(f"select pn_total_dollars('{u}')")) for u in U}
    old_town = json.loads(sql("select pn_town()", U[0]))
    assert any(m["bars"] > 0 for m in old_town["members"]), "the old data should have bars"
    old_dirty = int(sql("select count(*) from town_history where kind='dirty'"))
    assert sum(before.values()) > 0 and old_dirty > 0, (before, old_dirty)

    migrate(sql, after="history_actor.sql")                                    # the new migrations

    after = {u: int(sql(f"select pn_total_dollars('{u}')")) for u in U}
    assert after == before, (before, after)                                    # every BUX balance survives
    assert sql("select sum(bux) from habit_logs") == str(sum(before[u] + 2 * (u in U[:2]) for u in U)), "earned BUX equals old earnings"
    town = json.loads(sql("select pn_town()", U[0]))
    me = next(m for m in town["members"] if m["id"] == U[0])
    assert [(m["clean"], m["fed"], m["tomatoed"]) for m in town["members"]] == [(3, 3, False)] * 5   # everyone starts fresh
    assert "bars" not in me and me["dollars"] == before[U[0]]
    assert int(sql("select count(*) from ward_state")) == 6                    # only the weeks that are running
    assert sql("select to_regclass('tomato_hits')") == ""                      # old splats are gone with the old table
    assert sql("select count(*) from town_history where kind='dirty' and detail is null") == "0"
    assert sql("select count(*) from town_history where kind='dirty' and occurred_at > now()") == "0"
    page = json.loads(sql("select pn_history()", U[0]))
    assert page["events"] and all("detail" in e for e in page["events"])
    assert sql("select count(*) from pg_proc where proname in ('pn_sim','pn_counts','pn_bar_events','pn_assignment_state','pn_history_dirty')") == "0"
    print("Local PostgreSQL meter migration tests passed.")


if __name__ == "__main__":
    run_local(exercise)
