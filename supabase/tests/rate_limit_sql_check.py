# Local verification of supabase/migrations/20261228090000_rate_limits.sql against a real Postgres.
# Requires: pip install pgserver "psycopg[binary]". Creates a stub auth schema; never run against a real project.
import pgserver, psycopg, sys, uuid
srv = pgserver.get_server("/tmp/pgdata_rl", cleanup_mode=None)
uri = srv.get_uri()
conn = psycopg.connect(uri, autocommit=True)
cur = conn.cursor()
cur.execute("drop schema if exists auth cascade; create schema auth;")
cur.execute("""
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
end $$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
""")
cur.execute("drop schema if exists public cascade; create schema public; grant usage on schema public to anon, authenticated;")
sql = open("supabase/migrations/20261228090000_rate_limits.sql").read()
cur.execute(sql)
cur.execute("grant usage on schema public to authenticated")
ua, ub = str(uuid.uuid4()), str(uuid.uuid4())
cur.execute("insert into auth.users values (%s),(%s)", (ua, ub))
fails = []
def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond: fails.append(name)

def as_user(uid, q, params=()):
    c = psycopg.connect(uri, autocommit=True); k = c.cursor()
    k.execute("set role authenticated")
    k.execute("select set_config('request.jwt.claim.sub', %s, false)", (uid or "",))
    try:
        k.execute(q, params)
        try: r = k.fetchall()
        except psycopg.ProgrammingError: r = None
        return ("ok", r)
    except psycopg.Error as e:
        return ("err", str(e).strip().splitlines()[0])
    finally:
        c.close()

# Allow up to limit, then refuse
q = "select * from public.consume_rate_limit('ai.assistant', 3, 3600)"
res = [as_user(ua, q)[1][0] for _ in range(5)]
check("first 3 allowed", [r[0] for r in res[:3]] == [True, True, True])
check("4th and 5th refused", [r[0] for r in res[3:]] == [False, False])
check("remaining hits decrease to 0", [r[1] for r in res] == [2, 1, 0, 0, 0])
check("refused call returns positive retry_after", res[3][2] > 0)
# Isolation: user B has its own bucket
rb = as_user(ub, q)[1][0]
check("user B unaffected by user A exhaustion", rb[0] is True)
# Different bucket is independent
rc = as_user(ua, "select * from public.consume_rate_limit('ai.speech', 3, 3600)")[1][0]
check("different bucket independent", rc[0] is True)
# Unauthenticated (no sub) is rejected
u = as_user(None, q)
check("unauthenticated call raises", u[0] == "err" and "UNAUTHENTICATED" in u[1])
# Input validation
check("invalid bucket rejected", as_user(ua, "select * from public.consume_rate_limit('', 3, 3600)")[0] == "err")
check("zero limit rejected", as_user(ua, "select * from public.consume_rate_limit('x', 0, 3600)")[0] == "err")
check("oversized window rejected", as_user(ua, "select * from public.consume_rate_limit('x', 3, 999999)")[0] == "err")
# Users cannot touch the counter table directly
d = as_user(ua, "select count(*) from public.rate_limit_buckets")
check("direct SELECT on counters denied", d[0] == "err")
d = as_user(ua, "delete from public.rate_limit_buckets")
check("direct DELETE on counters denied", d[0] == "err")
d = as_user(ua, "update public.rate_limit_buckets set hits = 0")
check("direct UPDATE on counters denied", d[0] == "err")
# Anon cannot execute
c = psycopg.connect(uri, autocommit=True); k = c.cursor(); k.execute("set role anon")
try:
    k.execute("select * from public.consume_rate_limit('x', 3, 3600)"); check("anon execute denied", False)
except psycopg.Error as e:
    check("anon execute denied", "permission denied" in str(e))
c.close()
# Deleting the auth user cascades rate-limit rows
cur.execute("select count(*) from public.rate_limit_buckets where user_id=%s", (ua,))
before = cur.fetchone()[0]
cur.execute("delete from auth.users where id=%s", (ua,))
cur.execute("select count(*) from public.rate_limit_buckets where user_id=%s", (ua,))
check(f"auth user delete cascades rate-limit rows ({before} -> 0)", cur.fetchone()[0] == 0)
print("FAILS:", fails)
sys.exit(1 if fails else 0)
