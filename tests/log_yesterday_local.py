"""Yesterday's habits can still be checked off for BUX. Older days cannot."""
import json
from local_postgres import bootstrap, migrate, run_local
A, G = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 3)]


def exercise(env):
    sql = bootstrap(env); migrate(sql)
    sql("create or replace function pn_today() returns date language sql stable as $$select date '2026-12-02'$$")
    sql(f"""insert into auth.users(id,email) values('{A}','a');
    insert into groups(id,name,creator_id,current_week,started_on) values('{G}','Town','{A}','2026-11-30','2026-11-30');
    update profiles set look='{{}}', group_id='{G}' where id='{A}';
    insert into habits(user_id,name,starts_on,position) select '{A}','Habit '||i,'2026-12-01',i from generate_series(1,2) i;""")
    h = sql(f"select id from habits where user_id='{A}' order by position").splitlines()
    def bux(): return int(sql(f"select pn_total_dollars('{A}')"))
    def on(habit, day, fails=None): return sql(f"select log_habit_on('{habit}','{day}')", A, fails)
    start = bux()
    r = json.loads(on(h[0], '2026-12-01'))
    assert r['changed'] and r['dollars'] == start + 1 and bux() == start + 1
    assert not json.loads(on(h[0], '2026-12-01'))['changed'] and bux() == start + 1   # once per habit per day
    assert json.loads(on(h[0], '2026-12-02'))['changed'] and bux() == start + 2       # today still works through it
    assert sql(f"select string_agg(day::text, ',' order by day) from habit_logs where habit_id='{h[0]}'") == '2026-12-01,2026-12-02'
    on(h[1], '2026-11-30', 'Only today and yesterday')
    on(h[1], '2026-12-03', 'Only today and yesterday')
    sql(f"update habits set starts_on='2026-12-02' where id='{h[1]}'")
    on(h[1], '2026-12-01', 'not active that day')
    sql(f"select log_habit_on('{h[1]}','2026-12-02')", fails='Not signed in')
    print('log yesterday ok')


if __name__ == '__main__':
    run_local(exercise)
