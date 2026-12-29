#!/usr/bin/env bash
# Run only from the disposable database runner. Disconnect rolls back each failure.
set -euo pipefail
case "${TEST_DATABASE_URL:?}" in
  *\?*|*\#*) exit 1 ;;
  postgresql://*@localhost:*/*|postgresql://*@127.0.0.1:*/*) ;;
  *) exit 1 ;;
esac

expect_refusal() {
  local fixture="$1" expected="$2" output
  # Open the transaction before the fixture. Run the same catalog assertions
  # in that transaction, without the standalone transaction wrapper.
  if output=$(sed '/^BEGIN READ ONLY;$/d; /^ROLLBACK;$/d' supabase/checks/directory-release.sql |
    psql -X --dbname="$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -c BEGIN -c "$fixture" -f - 2>&1); then
    echo "Directory check missed: $expected" >&2
    exit 1
  fi
  if [[ "$output" != *"ERROR:  $expected"* ]]; then
    echo "$output" >&2
    exit 1
  fi
}

expect_refusal 'CREATE VIEW public.member_list AS SELECT * FROM public.users;
  GRANT SELECT ON public.member_list TO anon' 'Review directory view ownership'
expect_refusal 'CREATE VIEW public.invoker_list WITH (security_invoker=true) AS SELECT id FROM public.users;
  CREATE MATERIALIZED VIEW public.member_cache AS SELECT * FROM public.invoker_list WITH NO DATA' 'Review directory view ownership'
expect_refusal 'CREATE FUNCTION public.member_list() RETURNS SETOF public.users
  LANGUAGE sql SECURITY DEFINER AS $$ SELECT * FROM public.users $$;
  GRANT EXECUTE ON FUNCTION public.member_list() TO anon' 'Review anonymous access'
expect_refusal 'ALTER TABLE public.users DISABLE ROW LEVEL SECURITY' 'Review directory relation and grants'
echo 'Directory refusal checks passed'
