"""A character card stays tied to its displayed town across another tab's switch."""
import json
from pathlib import Path
from local_postgres import bootstrap, migrate, run_local
A,B,C=[f'00000000-0000-4000-8000-{i:012}' for i in range(1,4)]
DAY='2026-12-01'
def exercise(env):
 sql=bootstrap(env); migrate(sql,upto='single_care_cycle.sql')
 sql(Path('supabase/migrations/20261201000010_member_day_town.sql').read_text())
 sql(f"create or replace function pn_today() returns date language sql stable as $$select date '{DAY}'$$")
 for uid in [A,B,C]:
  sql(f"insert into auth.users(id,email) values('{uid}','{uid}')")
  sql("select set_initial_habits(array['Walk','Read'])",uid)
 one=sql("select create_group('One')",A)
 code=sql(f"select invite_code from groups where id='{one}'")
 sql(f"select join_group('{code}')",B)
 two=sql("select create_group('Two')",A)
 # A still has the first town's card open; selected town has moved to Two.
 sql(f"select pn_member_day('{B}','{DAY}')",A,fails='current member')
 got=json.loads(sql(f"select pn_member_day('{B}','{DAY}','{one}')",A))
 assert got['member_id']==B and got['total']==2
 sql(f"select pn_member_day('{B}','{DAY}','{one}')",C,fails='not in this town')
 sql(f"select pn_member_day('{B}','{DAY}','{two}')",A,fails='current member')
 sql(f"select pn_member_day('{B}','2026-12-02','{one}')",A,fails='past or current')
 sql(f"set role anon; select pn_member_day('{B}','{DAY}','{one}')",fails='permission denied')
 assert set(got['habits'][0])=={'name','done'}
 print('PASS displayed-town member lookup across tab switches; nonmember, unrelated target, future date, anonymous access denied; no private balance data')
run_local(exercise)
