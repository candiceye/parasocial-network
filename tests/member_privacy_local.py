"""Balance privacy and selected-day permissions in a throwaway PostgreSQL.
Run: LC_ALL=en_US.UTF-8 python3 tests/member_privacy_local.py
No Supabase connection or credentials are used.
"""
import json

from local_postgres import bootstrap, migrate, run_local

A, B, C, D, G, H = [f"00000000-0000-4000-8000-{i:012}" for i in range(1, 7)]


def exercise(env):
    sql = bootstrap(env)
    migrate(sql, upto="undo.sql")
    # Fix the game day, independently of UTC or the host's time zone.
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2024-03-06'$$")
    sql(f"""
      insert into auth.users(id,email) values ('{A}','ana'),('{B}','bob'),('{C}','cat'),('{D}','dan');
      insert into groups(id,name,creator_id) values ('{G}','Town','{A}'),('{H}','Other','{C}');
      update profiles set group_id='{G}', look='{{}}' where id in ('{A}','{B}');
      update profiles set group_id='{H}', look='{{}}' where id='{C}';
      insert into habits(user_id,name,starts_on,ends_on,position) values
        ('{A}','Ana private log','2024-03-04',null,0),
        ('{B}','Old habit','2024-03-04','2024-03-05',0),
        ('{B}','New habit','2024-03-05',null,0),
        ('{B}','Read','2024-03-04',null,1),
        ('{B}','Next week','2024-03-11',null,2),
        ('{C}','Other town secret','2024-03-04',null,0);
      insert into habit_logs(habit_id,user_id,day,bux)
        select id,user_id,'2024-03-04',1 from habits where name in ('Ana private log','Old habit');
      insert into habit_logs(habit_id,user_id,day,bux)
        select id,user_id,'2024-03-05',1 from habits where name='New habit';
      insert into habit_logs(habit_id,user_id,day,bux)
        select id,user_id,'2024-03-06',1 from habits where name='New habit';
      insert into bux_ledger(user_id,delta,reason) values ('{B}',-5,'undo');
      insert into tomato_receipts(actor_id,request_id,action) values ('{B}','old-purchase','buy');
    """)

    def town(actor):
        return json.loads(sql("select pn_town()", actor))

    def day(actor, target=B, selected="2024-03-06"):
        return json.loads(sql(f"select pn_member_day('{target}','{selected}')", actor))

    before = {actor: town(actor) for actor in (A, B, C, D)}
    migrate(sql, after="undo.sql", upto="member_day.sql")
    for actor in (A, B, C, D):
        expected = before[actor]
        for member in expected["members"]:
            if member["id"] != actor:
                member["dollars"] = None
        assert town(actor) == expected, "Migration changes only balance visibility in pn_town"
    assert next(m for m in town(A)["members"] if m["id"] == A)["dollars"] == 1
    assert next(m for m in town(B)["members"] if m["id"] == B)["dollars"] == -4
    assert town(C)["members"][0]["dollars"] == 0
    assert town(D)["members"] == []
    sql("set role anon; select pn_town()", fails="permission denied")
    sql("set role authenticated; select pn_town()", fails="Not signed in")

    # Definer functions must not offer an alternate arbitrary-user accounting route.
    for role in ("authenticated", "anon"):
        for function in ("pn_total_dollars", "pn_earned_dollars", "pn_tomatoes"):
            assert sql(f"select has_function_privilege('{role}','public.{function}(uuid)','EXECUTE')") == "f"
            for target in (A, B, C):
                sql(f"set role {role}; set request.jwt.claim.sub='{A}'; select {function}('{target}')",
                    fails="permission denied")
        sql(f"set role {role}; select pn_tomato_action('probe','{B}')", fails="permission denied")
        for table in ("bux_ledger", "tomato_receipts", "undo_receipts", "town_history"):
            sql(f"set role {role}; select * from {table}", fails="permission denied")
    # Direct logs retain RLS, even when filtering by a known other member or habit.
    assert sql("select count(*) from habit_logs", A) == "1"
    for viewer, target in ((A, B), (B, A), (C, B), (D, B)):
        assert sql(f"select count(*) from habit_logs where user_id='{target}'", viewer) == "0"
    sql("set role anon; select * from habit_logs", fails="permission denied")

    # Only a narrow shape is returned. Historical start/end dates are exclusive at ends_on.
    monday = day(A, selected="2024-03-04")
    assert monday["habits"] == [{"name": "Old habit", "done": True}, {"name": "Read", "done": False}]
    for selected in ("2024-03-05", "2024-03-06"):
        detail = day(A, selected=selected)
        assert set(detail) == {"member_id", "day", "done", "total", "habits"}
        assert detail["habits"] == [{"name": "New habit", "done": True}, {"name": "Read", "done": False}]
        assert detail == day(B, selected=selected)
        tile = next(d for m in town(A)["members"] if m["id"] == B for d in m["days"] if d["day"] == selected)
        assert (detail["done"], detail["total"]) == (tile["done"], tile["total"]) == (1, 2)
    for viewer, target in ((A, C), (C, B), (D, B), (A, D), (A, H)):
        sql(f"select pn_member_day('{target}','2024-03-06')", viewer, "current member")
    for selected in ("null", "'2024-03-03'", "'2024-03-07'", "'2024-03-11'"):
        sql(f"select pn_member_day('{B}',{selected})", A, "past or current day this week")
    sql(f"select pn_member_day('{B}','not-a-date')", A, "invalid input syntax")
    sql("select pn_member_day(null,'2024-03-06')", A, "current member")
    sql(f"set role anon; select pn_member_day('{B}','2024-03-06')", fails="permission denied")
    sql(f"set role authenticated; select pn_member_day('{B}','2024-03-06')", fails="Not signed in")

    # Undo disappears from details, charges only the owner, and history remains usable.
    habit = sql(f"select id from habits where user_id='{B}' and name='New habit'")
    result = json.loads(sql(f"select undo_habit('{habit}')", B))
    assert (result["dollars_before"], result["dollars"]) == (-4, -6)
    assert day(A)["habits"][0] == {"name": "New habit", "done": False}
    assert day(A)["done"] == 0
    assert next(m for m in town(A)["members"] if m["id"] == B)["dollars"] is None
    history = json.loads(sql("select pn_history()", A))["events"]
    assert any(e["kind"] == "undo" for e in history)
    assert any(e["detail"] == "bux" for e in history)
    assert all("dollars" not in e and "bux" not in e for e in history)
    sql(f"select undo_habit('{habit}')", A, "not yours")

    # Scheduled departure keeps current membership. Actual departure revokes it immediately.
    sql(f"update profiles set leaving=true where id='{B}'")
    assert day(A)["total"] == 2
    sql(f"update profiles set group_id=null where id='{B}'")
    sql(f"select pn_member_day('{B}','2024-03-06')", A, "current member")
    sql(f"select pn_member_day('{A}','2024-03-06')", B, "current member")
    assert all(m["id"] != B for m in town(A)["members"])
    print("PASS: private balances, direct permissions, own/same-town/stranger/anon, selected dates, undo and departure")


if __name__ == "__main__":
    run_local(exercise)
