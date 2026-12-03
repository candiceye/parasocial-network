"""Town management, preservation and real lock races in disposable PostgreSQL."""
import json
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from local_postgres import bootstrap, migrate, run_local

A, B, C, D = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 5)]
DAY, WEEK = '2026-11-24', '2026-11-23'


def exercise(env):
    env['PGOPTIONS'] = '-c statement_timeout=8000 -c deadlock_timeout=200ms'
    sql = bootstrap(env)
    migrate(sql, upto='12_tomato_targets.sql')
    sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{DAY}'$$")
    sql(f"insert into auth.users(id,email) values ('{A}','a'),('{B}','b'),('{C}','c'),('{D}','d')")
    g = sql("select create_group('Original')", A)
    invite = sql(f"select invite_code from groups where id='{g}'")
    sql(f"select join_group('{invite}')", B)
    sql(f"select join_group('{invite}')", C)
    other = sql("select create_group('Other')", D)
    for actor in (A, B, C, D):
        sql("select set_initial_habits(array['Walk','Read'])", actor)
        sql(f"update profiles set look='{{}}', reveal_seen_week='{WEEK}' where id='{actor}'")
        sql(f"insert into bux_ledger(user_id,delta,reason) values('{actor}',40,'undo')")
        sql(f"select daily_check_in('{actor}','{DAY}',gen_random_uuid())", actor)
    sql(f"insert into bux_ledger(user_id,delta,reason) values('{D}',-50,'undo')")
    sql(f"insert into push_subscriptions(endpoint,user_id,p256dh,auth) values('https://example.test/push','{A}','test','test')")
    pairs = json.dumps([{'caretaker': A, 'ward': B}, {'caretaker': B, 'ward': C}, {'caretaker': C, 'ward': A}])
    sql(f"select pn_apply_week('{g}','{WEEK}','{DAY}','{pairs}')")
    habit = sql(f"select id from habits where user_id='{A}' order by position limit 1")
    sql(f"select log_habit('{habit}',null::text)", A)
    sql(f"select undo_habit('{habit}','{DAY}',gen_random_uuid())", A)
    sql(f"select log_habit('{habit}',null::text)", A)
    for actor in (A, B):
        sql("select buy_sign(gen_random_uuid())", actor)
        sql("select buy_sign(gen_random_uuid())", actor)
        sql("select buy_care('food',gen_random_uuid())", actor)
        sql("select buy_care('soap',gen_random_uuid())", actor)
        sql("select buy_tomato('one'); select buy_tomato('two')", actor)
    sql(f"select use_sign('{g}','Kept receipt',gen_random_uuid())", A)
    sql(f"select write_billboard('{g}','Legacy receipt',gen_random_uuid())", B)
    sql(f"select use_care('food','{B}','{WEEK}',gen_random_uuid())", A)
    sql(f"select throw_tomato('{A}','self')", A)
    sql(f"insert into meter_events values('{g}','{WEEK}','{A}','{DAY}','clean',1)")
    sql(f"update profiles set leaving=true where id='{C}'")

    # Snapshot every public table other than explicitly town-scoped rows. Profile
    # comparison excludes only the four membership fields intentionally cleared.
    personal = sql("select string_agg(tablename,',' order by tablename) from pg_tables where schemaname='public' and tablename not in ('groups','profiles','assignments','ward_state','meter_events','town_history','town_billboards','disbanded_towns')").split(',')
    def snapshot():
        result = {table: sql(f"select coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text),'[]') from {table} r") for table in personal}
        result['accounts'] = sql("select jsonb_agg(to_jsonb(u) order by id) from auth.users u")
        result['profiles'] = sql("select jsonb_agg(to_jsonb(p)-array['group_id','slot','leaving','reveal_seen_week'] order by id) from profiles p")
        result['balances'] = sql("select jsonb_agg(jsonb_build_array(id,pn_total_dollars(id),pn_tomatoes(id)) order by id) from profiles")
        return result
    before = snapshot()
    migrate(sql, after='12_tomato_targets.sql')
    assert before == snapshot(), 'Migration changed existing account data'

    for rpc in ('rename_town', 'disband_town'):
        for actor in (B, D):
            sql(f"select {rpc}('{g}','Original')", actor, 'Only the current town creator')
        sql(f"select {rpc}('{g}','Original')", fails='Not signed in')
        sql(f"set role anon; select public.{rpc}('{g}','Original')", fails='permission denied')
        assert sql(f"select has_function_privilege('authenticated','{rpc}(uuid,text)','execute')") == 't'
    sql('select * from disbanded_towns', A, 'permission denied')
    sql("insert into disbanded_towns values(gen_random_uuid(),gen_random_uuid(),'fake')", A, 'permission denied')
    assert sql("select relrowsecurity from pg_class where oid='disbanded_towns'::regclass") == 't'
    for name in ("null", "''", "E' \\t\\n '", "repeat('x',41)"):
        sql(f"select rename_town('{g}',{name})", A, '1 to 40')
    sql(f"select rename_town('{g}',repeat('x',40))", A)
    sql(f"select rename_town('{g}',E' \\tRenamed\\n ')", A)
    assert sql(f"select name from groups where id='{g}'") == 'Renamed'
    for name in ("null", "'Original'", "' Renamed '", "'renamed'"):
        sql(f"select disband_town('{g}',{name})", A, 'exactly')

    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda _: sql(f"select disband_town('{g}','Renamed')", A), range(2)))
    assert snapshot() == before, 'Disband changed personal records or balances'
    for table in ('assignments', 'ward_state', 'meter_events', 'town_history', 'town_billboards'):
        assert sql(f"select count(*) from {table} where group_id='{g}'") == '0', table
    assert sql(f"select count(*) from groups where id='{g}'") == '0'
    assert sql(f"select count(*) from profiles where id in ('{A}','{B}','{C}') and group_id is null and slot is null and reveal_seen_week is null and not leaving") == '3'
    assert sql(f"select count(*) from groups where id='{other}'") == '1'
    sql(f"select join_group('{invite}')", B, 'not valid')
    new = sql("select create_group('Renamed')", A)
    # Same name, different UUID. Successful old retries cannot follow the creator.
    sql(f"select disband_town('{g}','Renamed')", A)
    sql(f"select disband_town('{g}','Original')", A, 'no longer exists')
    sql(f"select disband_town('{g}','Renamed')", B, 'no longer exists')
    sql(f"select rename_town('{g}','Changed')", A, 'Only the current')
    assert sql(f"select group_id from profiles where id='{A}'") == new
    # A creator who moves out of a town nobody else lives in closes it (town_handoff_locking),
    # so a leftover invite can never lead into a town nobody can manage.
    other_invite = sql(f"select invite_code from groups where id='{other}'")
    sql("select set_leaving(true)", D)
    assert sql(f"select count(*) from groups where id='{other}'") == '0'
    for rpc in ('rename_town', 'disband_town'):
        sql(f"select {rpc}('{other}','Other')", D, 'no longer exists' if rpc == 'disband_town' else 'Only the current')
    sql(f"select join_group('{other_invite}')", D, 'not valid')
    assert snapshot() == before
    sql(f"select disband_town('{new}','Renamed')", A)  # Waiting town works too.

    # Deterministic overlapping transactions. Observe a real blocked backend
    # before releasing its blocker; no race relies on a guessed sleep duration.
    def launch(query, actor=None, label='race'):
        prefix = f"set role authenticated; set request.jwt.claim.sub='{actor}';" if actor else ''
        proc = subprocess.Popen(['psql', '-XAtq', '-v', 'ON_ERROR_STOP=1'], env={**env, 'PGAPPNAME': label},
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        proc.stdin.write('begin;' + prefix + query + "; select 'READY';\n")
        proc.stdin.flush()
        while True:
            line = proc.stdout.readline()
            if line.strip() == 'READY':
                return proc
            if not line:
                raise AssertionError(proc.stderr.read())

    def finish(proc):
        out, err = proc.communicate('commit;\n', timeout=10)
        assert proc.returncode == 0, (out, err)

    def wait_blocked(label):
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            if sql(f"select count(*) from pg_stat_activity where application_name='{label}' and wait_event_type='Lock'") != '0':
                return
            time.sleep(.02)
        raise AssertionError(f'{label} never blocked')

    def race(blocker_query, contender_query, actor=A, contender_actor=A, failure=None, label='contender'):
        blocker = launch(blocker_query, actor)
        def contender():
            local_env = {**env, 'PGAPPNAME': label}
            prefix = f"set role authenticated;set request.jwt.claim.sub='{contender_actor}';" if contender_actor else ''
            return subprocess.run(['psql', '-XAtq', '-v', 'ON_ERROR_STOP=1'], env=local_env, input=prefix + contender_query,
                                  capture_output=True, text=True, timeout=10)
        try:
            with ThreadPoolExecutor(1) as pool:
                task = pool.submit(contender)
                wait_blocked(label)
                finish(blocker)
                result = task.result()
                if failure:
                    assert result.returncode and failure in result.stderr, result.stderr
                else:
                    assert result.returncode == 0, result.stderr
                return result.stdout.strip()
        finally:
            if blocker.poll() is None:
                blocker.kill()
                blocker.communicate()

    def town(name='Race'):
        gid = sql(f"select create_group('{name}')", A)
        code = sql(f"select invite_code from groups where id='{gid}'")
        return gid, code

    gid, code = town()
    # Join already holds town lock, so the newly joined member is detached too.
    race(f"select join_group('{code}')", f"select disband_town('{gid}','Race')", actor=B)
    assert sql(f"select group_id is null and slot is null from profiles where id='{B}'") == 't'
    gid, code = town()
    # The invite was read before deletion committed, but join rechecks after waiting.
    race(f"select disband_town('{gid}','Race')", f"select join_group('{code}')", contender_actor=B, failure='not valid')
    gid, _ = town()
    race(f"select disband_town('{gid}','Race')", f"select disband_town('{gid}','Race')")
    gid, _ = town()
    race(f"select rename_town('{gid}','New name')", f"select disband_town('{gid}','Race')", failure='exactly')
    sql(f"select disband_town('{gid}','New name')", A)
    gid, _ = town()
    race(f"select disband_town('{gid}','Race')", f"select rename_town('{gid}','Too late')", failure='Only the current')
    gid, _ = town()
    race(f"select disband_town('{gid}','Race')", f"select buy_sign(gen_random_uuid())", failure='current town')
    gid, _ = town()
    # The purchase succeeds in an expanded town before disband wins.
    sql(f"update town_memberships set slot=4 where user_id='{A}' and group_id='{gid}'")
    sql(f"update profiles set slot=4 where id='{A}'")
    # Legacy paid billboard inserts a town FK while holding the profile lock.
    # Holding that profile first then submitting disband exercises the risky order.
    blocker = launch(f"select id from profiles where id='{A}' for no key update", None)
    with ThreadPoolExecutor(1) as pool:
        task = pool.submit(lambda: sql(f"set application_name='billboard-disband'; select disband_town('{gid}','Race')", A))
        wait_blocked('billboard-disband')
        out, err = blocker.communicate(f"set role authenticated;set request.jwt.claim.sub='{A}';select write_billboard('{gid}','During disband',gen_random_uuid());commit;", timeout=10)
        assert blocker.returncode == 0, err
        task.result()
    assert sql(f"select count(*) from billboard_receipts where group_id='{gid}'") == '1'

    gid, _ = town()
    pairs = json.dumps([{'caretaker': A, 'ward': A}])
    start = f"select pn_apply_week('{gid}','{WEEK}','{DAY}','{pairs}')"
    race(start, f"select disband_town('{gid}','Race')", actor=None)
    assert sql(f"select count(*) from assignments where group_id='{gid}'") == '0'
    gid, _ = town()
    start = f"select pn_apply_week('{gid}','{WEEK}','{DAY}','{pairs}')"
    race(f"select disband_town('{gid}','Race')", start, contender_actor=None, failure='No such group')

    gid, _ = town()
    sql(f"select pn_apply_week('{gid}','{WEEK}','{DAY}','{pairs}')")
    # A drain holding state must be allowed to insert history before DELETE's
    # stronger town lock. This catches a cascade/state/FK lock cycle.
    blocker = launch(f"select ward_id from ward_state where group_id='{gid}' for update", None)
    with ThreadPoolExecutor(1) as pool:
        task = pool.submit(lambda: sql(f"set application_name='drain-disband';select disband_town('{gid}','Race')", A))
        wait_blocked('drain-disband')
        out, err = blocker.communicate(f"select pn_catch_up('{gid}','{WEEK}','{A}',date '{DAY}'+1);commit;", timeout=10)
        assert blocker.returncode == 0, err
        task.result()
    assert sql(f"select count(*) from meter_events where group_id='{gid}'") == '0'
    print('PASS: permissions, names, exact confirmation, full player/balance preservation, started/waiting deletion, recreation and idempotent retry; real join/rename/purchase/start/drain lock races')


if __name__ == '__main__':
    run_local(exercise)
