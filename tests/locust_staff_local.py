"""Daily shop stock, and the locust staff: 5 BUX, kept in the sack, one swarm per town per day,
a whole block loses 2 Fed and 1 Clean, and the damage counts against caretakers in the ranking at once."""
import json
from local_postgres import bootstrap, migrate, run_local
A, B, C, D, G = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 6)]
WK = '2026-11-30'
R = [f'10000000-0000-4000-8000-{i:012}' for i in range(1, 40)]


def exercise(env):
    sql = bootstrap(env); migrate(sql)
    def today(d): sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{d}'$$")
    today('2026-12-02')
    sql(f"""insert into auth.users(id,email) values('{A}','a'),('{B}','b'),('{C}','c'),('{D}','d');
    update profiles set look='{{}}', display_name=case id when '{A}' then 'Ana' when '{B}' then 'Bo' when '{C}' then 'Cy' else 'Di' end;
    insert into groups(id,name,creator_id,current_week,started_on) values('{G}','Town','{A}','{WK}','{WK}');""")
    for u in (A, B, C, D): sql(f"update profiles set group_id='{G}' where id='{u}'")
    sql(f"""insert into town_memberships(user_id,group_id,slot) select id,'{G}',0 from profiles on conflict do nothing;
    update town_memberships set slot=case user_id when '{A}' then 0 when '{B}' then 1 when '{C}' then 2 else 3 end where group_id='{G}';
    insert into assignments(group_id,week_start,starts_on,caretaker_id,ward_id) values
      ('{G}','{WK}','{WK}','{A}','{B}'),('{G}','{WK}','{WK}','{B}','{C}'),('{G}','{WK}','{WK}','{C}','{D}'),('{G}','{WK}','{WK}','{D}','{A}');
    update ward_state set clean=3, fed=3, drained_through='2026-12-02';
    update ward_state set clean=0, fed=1 where ward_id='{C}';
    insert into town_wallets(user_id,group_id) select id,'{G}' from profiles on conflict do nothing;
    update town_wallets set balance=case user_id when '{A}' then 6 else 30 end;""")
    def state(u): return sql(f"select clean||'/'||fed from ward_state where ward_id='{u}'")
    def bux(u): return int(sql(f"select balance from town_wallets where user_id='{u}'"))
    def use(u, block, req, fails=None): return sql(f"select use_locust_staff('{block}','{req}','{G}')", u, fails)

    def shop(u): return json.loads(sql("select pn_shop()", u))
    def buy(u, req, fails=None): return sql(f"select buy_locust_staff('{req}','{G}')", u, fails)

    # The shelf for a town of 4: Food 8, Soap 8, Tomatoes 2, Markers 2, Staffs 2.
    assert {k: v['total'] for k, v in shop(A)['stock'].items()} == {'food': 8, 'soap': 8, 'tomato': 2, 'marker': 2, 'staff': 2}
    for n in range(8): sql(f"select buy_care('food','{R[10 + n]}','{G}')", B)
    sql(f"select buy_care('food','{R[18]}','{G}')", D, 'Sold out for today')
    assert bux(B) == 22 and bux(D) == 30 and shop(D)['stock']['food']['left'] == 0 and shop(D)['stock']['soap']['left'] == 8
    sql(f"select buy_tomato('{R[20]}','{G}')", B); sql(f"select buy_tomato('{R[21]}','{G}')", D)
    sql(f"select buy_tomato('{R[22]}','{G}')", C, 'Sold out for today')
    assert bux(C) == 30 and shop(C)['stock']['tomato']['left'] == 0
    sql(f"select use_care('food','{C}','{WK}','{R[23]}','{G}')", B)        # using an item is not buying one
    assert state(C) == '0/2'
    sql(f"update ward_state set fed=1 where ward_id='{C}'")

    use(A, 'east', R[0], 'You need a locust staff')
    assert json.loads(buy(A, R[5]))['staffs'] == 1 and bux(A) == 1 and shop(A)['staffs'] == 1
    assert json.loads(buy(A, R[5]))['staffs'] == 1 and bux(A) == 1          # same request, one staff
    buy(A, R[6], 'You need 5 BUX')
    buy(B, R[7])
    buy(D, R[8], 'Sold out for today')                                      # only 2 a day
    assert bux(D) == 28 and shop(D)['stock']['staff']['left'] == 0 and shop(D)['staffs'] == 0 and shop(D)['swarm'] is None

    use(A, 'north', R[0], 'Pick the West block or the East block')
    r = json.loads(use(A, 'east', R[0]))
    # East is the even home slots: Ana (0) and Cy (2). Nobody goes below 0.
    assert r['changed'] and r['hit'] == 2 and r['staffs'] == 0 and bux(A) == 1, r
    assert shop(B)['swarm'] == {'block': 'east', 'by_me': False, 'actor_name': 'Ana', 'victims': sorted([A, C])} or sorted(shop(B)['swarm']['victims']) == sorted([A, C])
    assert shop(A)['swarm']['by_me'] and shop(A)['staffs'] == 0
    assert (state(A), state(C), state(B), state(D)) == ('2/1', '0/0', '3/3', '3/3')
    assert sql("select block, jsonb_array_length(victims) from locust_swarms") == 'east|2'
    assert sql(f"select (v->>'fed')||(v->>'clean') from locust_swarms, jsonb_array_elements(victims) v where v->>'id'='{C}'") == '10'
    assert sql("select actor_name||':'||target_name from town_history where kind='locust'") == 'Ana:East block'
    # A retry of the same request changes nothing and charges nothing. Any other swarm today is refused.
    assert not json.loads(use(A, 'east', R[0]))['changed'] and bux(A) == 1 and state(A) == '2/1'
    use(A, 'west', R[1], 'already hit this town today')
    use(B, 'west', R[2], 'already hit this town today')                    # Bo keeps the staff for another day
    assert shop(B)['staffs'] == 1 and state(B) == '3/3'
    assert sql("select count(*) from locust_swarms", B) == '1'       # town members can read it

    # Ranking. Di looks after Ana: full all week, then the swarm at noon Wednesday.
    def at(day, clock): return f"(timestamp '{day} {clock}' at time zone 'America/Los_Angeles')"
    sql(f"delete from ward_state_log where ward_id='{A}'; update locust_swarms set created_at={at('2026-12-02', '12:00')};")
    for day, clock, clean, fed in [('2026-11-30', '03:00', 3, 3), ('2026-12-01', '03:00', 3, 3), ('2026-12-02', '03:00', 3, 3), ('2026-12-02', '12:00', 2, 1)]:
        sql(f"insert into ward_state_log(group_id,week_start,ward_id,at,clean,fed,splatted,drained_through) values('{G}','{WK}','{A}',{at(day, clock)},{clean},{fed},false,'{day}')")
    def score(until): return [float(x) for x in sql(f"select fine_seconds, total_seconds from pn_week_scores('{G}','{WK}',{until}) where ward_id='{A}'").split('|')]
    fine, total = score(at('2026-12-03', '02:00'))
    assert total == 71 * 3600 and total - fine == 14 * 3600, (fine, total)   # not fine from the moment the swarm lands
    fine, total = score(at('2026-12-03', '12:00'))
    assert total - fine == 24 * 3600, (fine, total)                   # and it stays that way until the caretaker fixes it

    # The next day another swarm is allowed, if you can pay.
    today('2026-12-03')
    use(A, 'west', R[3], 'You need a locust staff')
    assert shop(A)['stock']['food']['left'] == 8 and shop(A)['stock']['staff']['left'] == 2 and shop(A)['swarm'] is None   # restocked
    r = json.loads(use(B, 'west', R[4]))
    assert r['hit'] == 2 and r['staffs'] == 0 and sql("select count(*) from locust_swarms") == '2'
    assert (state(B), state(D)) == ('1/0', '1/0')                     # the night's drain (2/2), then the swarm
    sql(f"select use_locust_staff('east','{R[4]}','{G}')", fails='Not signed in')
    print('locust staff ok')


if __name__ == '__main__':
    run_local(exercise)
