"""Current sign attribution and migration contract. Isolated local PostgreSQL only."""
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from local_postgres import MIGRATIONS, bootstrap, migrate, run_local

A, B, C, G, H = [f'00000000-0000-4000-8000-{i:012}' for i in range(1, 6)]
def rid(i): return f'30000000-0000-4000-8000-{i:012}'


def exercise(env):
    sql = bootstrap(env)
    migrate(sql, upto='03_sign_history.sql')
    sql(f"""
      insert into auth.users(id,email) values ('{A}','a'),('{B}','b'),('{C}','c');
      insert into groups(id,name,creator_id) values ('{G}','Town','{A}'),('{H}','Other','{C}');
      update profiles set group_id='{G}', display_name=case id when '{A}' then 'Alice' else 'Bob' end
        where id in ('{A}','{B}');
      update profiles set group_id='{H}' where id='{C}';
      insert into bux_ledger(user_id,delta,reason) values ('{A}',300,'undo'),('{B}',300,'undo');
      insert into sign_inventory values ('{A}',30),('{B}',30);
    """)
    def write(actor, i, message, kind='use_sign'):
        return json.loads(sql(f"select {kind}('{G}','{message}','{rid(i)}')", actor))
    def town(actor=A): return json.loads(sql('select pn_town()', actor))
    def board():
        return json.loads(sql(f"select jsonb_build_array(message,author_name) from town_billboards where group_id='{G}'"))
    old = write(A, 1, 'OLD')
    before = {actor: town(actor) for actor in (A, B, C)}
    # Compare the whole function source as well as populated runtime JSON. This
    # guards all existing branches, including inventory, habit names and meters.
    old_source = sql("select prosrc from pg_proc where oid='pn_town()'::regprocedure")
    old_acl = sql("select proacl from pg_proc where oid='pn_town()'::regprocedure")
    migration = (MIGRATIONS / '20261129000004_billboard_author.sql').read_text()
    sql(migration)
    added_line = "      'billboard_by', (select b.author_name from public.town_billboards b where b.group_id = g.id),\n"
    new_source = sql("select prosrc from pg_proc where oid='pn_town()'::regprocedure")
    assert new_source.replace(added_line, '') == old_source
    assert sql("select proacl from pg_proc where oid='pn_town()'::regprocedure") == old_acl
    for actor in (A, B, C):
        after = town(actor)
        assert after['group'].pop('billboard_by') is None
        assert after == before[actor]
    assert board() == ['OLD', None]  # No guessed backfill, even with matching History.
    assert write(A, 1, 'OLD') == old and board() == ['OLD', None]

    first = write(A, 2, 'ALICE')
    assert board() == ['ALICE', 'Alice']
    legacy = write(B, 2, 'BOB', 'write_billboard')
    assert board() == ['BOB', 'Bob']
    assert write(A, 2, 'ALICE') == first and board() == ['BOB', 'Bob']
    write(A, 3, 'SAME')
    write(B, 3, 'SAME')
    assert board() == ['SAME', 'Bob']  # Same text is still a new writer.
    assert write(B, 2, 'BOB', 'write_billboard') == legacy
    assert board() == ['SAME', 'Bob']
    # Equal transaction timestamps and opposite lexical names cannot select author.
    sql(f"""begin;
      set role authenticated;
      set request.jwt.claim.sub='{B}';
      select use_sign('{G}','TX B','{rid(4)}');
      set request.jwt.claim.sub='{A}';
      select write_billboard('{G}','TX A','{rid(4)}');
      commit;""")
    assert board() == ['TX A', 'Alice']

    # A transaction that started earlier writes last. Its History timestamp is
    # older than B's despite A owning the current sign. Synchronize via psql IO.
    proc = subprocess.Popen(['psql', '-XAtq', '-v', 'ON_ERROR_STOP=1'], env=env,
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, text=True)
    try:
        proc.stdin.write(f"begin; set role authenticated; set request.jwt.claim.sub='{A}'; select now() is not null;\n")
        proc.stdin.flush()
        assert proc.stdout.readline().strip() == 't'
        write(B, 5, 'NEWER TRANSACTION')
        out, err = proc.communicate(f"select use_sign('{G}','OLDER TRANSACTION','{rid(5)}'); commit;\n", timeout=10)
        assert proc.returncode == 0, err
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.communicate()
    assert board() == ['OLDER TRANSACTION', 'Alice']
    assert sql(f"select actor_name from town_history where group_id='{G}' and kind='sign' order by occurred_at desc,id desc limit 1") == 'Bob'

    # Actual simultaneous writes through both supported client paths.
    for i in range(10, 15):
        with ThreadPoolExecutor(2) as pool:
            futures = [pool.submit(write, A, i, 'RACE A'),
                       pool.submit(write, B, i, 'RACE B', 'write_billboard')]
            for future in futures: future.result()
        assert board() in (['RACE A', 'Alice'], ['RACE B', 'Bob'])
        g = town()['group']
        assert [g['billboard'], g['billboard_by']] == board()

    write(B, 20, 'PERSIST')
    sql(f"update profiles set display_name='Renamed' where id='{B}'")
    assert board() == ['PERSIST', 'Bob']
    sql(f"update profiles set group_id='{H}' where id='{A}'")
    assert write(A, 2, 'ALICE') == first and board() == ['PERSIST', 'Bob']
    sql(f"update profiles set group_id='{G}' where id='{A}'")
    sql(f"delete from auth.users where id='{B}'")
    assert board() == ['PERSIST', 'Bob']  # Snapshot outlives profile and receipt.
    assert town(C)['group']['billboard_by'] is None
    for role in ('anon', 'authenticated'):
        for statement in ('select author_name from town_billboards',
                          "update town_billboards set author_name='Forged'"):
            sql(f'set role {role}; {statement}', fails='permission denied')
    sql('set role anon; select pn_town()', fails='permission denied')
    sql('set role authenticated; select pn_town()', fails='Not signed in')
    print('PASS: unchanged pn_town contract/ACL, unknown legacy author, both write paths, stale retries, identical text, same transaction, inverted transaction order, concurrent writers, rename/deletion snapshots, privacy')


if __name__ == '__main__': run_local(exercise)
