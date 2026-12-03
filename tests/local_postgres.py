"""Isolated PostgreSQL fixture for migration and RPC regression tests."""
import os
import subprocess
import tempfile
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / "supabase/migrations"


def bootstrap(env):
    def sql(query, actor=None, fails=None):
        if actor:
            query = f"set role authenticated; set request.jwt.claim.sub='{actor}'; " + query
        r = subprocess.run(["psql", "-XAtq", "-v", "ON_ERROR_STOP=1"], env=env,
                           input=query, capture_output=True, text=True)
        if fails:
            assert r.returncode and fails in r.stderr, (r.stdout, r.stderr)
        else:
            assert r.returncode == 0, r.stderr
        return r.stdout.strip()

    sql("""
      create role authenticated; create role anon; create role service_role;
      create schema auth; grant usage on schema auth to authenticated;
      create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid$$;
      create schema extensions; create extension pgcrypto schema extensions;
    """)
    # CI and plain local PostgreSQL lack Supabase's notification extensions.
    core = next(MIGRATIONS.glob("*core.sql")).read_text()
    sql("\n".join(line for line in core.splitlines() if not line.startswith("create extension")))
    sql(next(MIGRATIONS.glob("*grants.sql")).read_text())
    return sql


def migrate(sql, upto=None, after=None):
    """Apply migrations in order. The cron schedule needs Supabase's pg_cron, so it is skipped.
    `after` skips files up to and including that suffix (core and grants come from bootstrap)."""
    started = after is None
    for path in sorted(MIGRATIONS.glob("*.sql")):
        name = path.name
        if not started:
            started = name.endswith(after)
            continue
        if name.endswith(("core.sql", "grants.sql", "cron.sql")):
            continue
        sql(path.read_text())
        if upto and name.endswith(upto):
            break


def run_local(exercise):
    # Ignore inherited connection settings, and disable TCP and external services.
    with tempfile.TemporaryDirectory(prefix="pn-tests-", dir="/tmp") as folder:
        env = {k: v for k, v in os.environ.items() if not k.startswith("PG")}
        env.update(PGHOST=folder, PGUSER="postgres", PGDATABASE="postgres", PGPORT="5432")
        cluster = str(Path(folder) / "data")
        subprocess.run(["initdb", "-A", "trust", "-U", "postgres", "-D", cluster],
                       env=env, stdout=subprocess.DEVNULL, check=True)
        ctl = ["pg_ctl", "-D", cluster]
        subprocess.run(ctl + ["-l", folder + "/server.log", "-o", f"-h '' -k {folder}", "-w", "start"],
                       env=env, check=True)
        try:
            exercise(env)
        finally:
            subprocess.run(ctl + ["-m", "immediate", "-w", "stop"], env=env, check=True)
