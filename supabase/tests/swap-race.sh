#!/usr/bin/env bash
# CI fixture for an empty, disposable database after the migration suite.
set -euo pipefail
if [[ ! ${TEST_DATABASE_URL:-} =~ ^postgresql://[^/]+@(localhost|127\.0\.0\.1):[0-9]+/[a-zA-Z0-9_]+$ ]]; then
  echo 'Use a disposable local database'
  exit 1
fi
swap_sql() {
  psql -X -qAt --dbname="$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 "$@"
}

swap_sql <<'SQL'
INSERT INTO auth.users(id,email) VALUES ('41000000-0000-4000-8000-000000000001','swap-race@youngmuslims.com');
INSERT INTO conferences(id,name,start_date,end_date,status,published_at)
  VALUES ('42000000-0000-4000-8000-000000000001','Concurrent swap',current_date,current_date,'published',now());
INSERT INTO sessions(id,conference_id,title,start_at,end_at,check_in_code)
  SELECT ('43000000-0000-4000-8000-00000000000'||n)::uuid,'42000000-0000-4000-8000-000000000001',
    'Session '||n,now(),now()+interval '1 hour','TEST' FROM generate_series(1,2) n;
INSERT INTO conference_attendees(conference_id,user_id)
  SELECT '42000000-0000-4000-8000-000000000001',id FROM users WHERE email='swap-race@youngmuslims.com';
SET ROLE authenticated;
SET request.jwt.claim.sub = '41000000-0000-4000-8000-000000000001';
SELECT signup_for_session('43000000-0000-4000-8000-000000000001');
SQL

# Keep the check-in transaction open until the replacement is actually waiting.
pipes=$(mktemp -d)
trap 'rm -f "$pipes/in" "$pipes/out"; rmdir "$pipes"' EXIT
mkfifo "$pipes/in" "$pipes/out"
swap_sql <"$pipes/in" >"$pipes/out" &
writer=$!
exec 8>"$pipes/in" 9<"$pipes/out"
cat >&8 <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '41000000-0000-4000-8000-000000000001';
SELECT check_in_to_session('43000000-0000-4000-8000-000000000001','TEST')->>'success';
SQL
read -r -t 10 -u 9 accepted
[[ $accepted == true ]] || { echo 'Expected a successful check-in'; exit 1; }

PGAPPNAME=ym_swap swap_sql <<'SQL' &
SET ROLE authenticated;
SET request.jwt.claim.sub = '41000000-0000-4000-8000-000000000001';
DO $$ DECLARE
  a uuid := '43000000-0000-4000-8000-000000000001';
  b uuid := '43000000-0000-4000-8000-000000000002';
  result jsonb;
BEGIN
  result := confirm_session_signup(b,ARRAY[a]);
  IF result->>'success' IS DISTINCT FROM 'false' OR result->'conflict_ids' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'Stale swap must require a new decision';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM session_signups s JOIN session_check_ins ci USING(session_id,user_id)
                 WHERE session_id=a AND user_id=get_current_user_id())
     OR EXISTS (SELECT 1 FROM session_signups WHERE session_id=b AND user_id=get_current_user_id()) THEN
    RAISE EXCEPTION 'Checked-in booking changed';
  END IF;
END $$;
SQL
swap=$!
for attempt in {1..100}; do
  waiting=$(swap_sql -c "SELECT count(*) FROM pg_stat_activity WHERE application_name='ym_swap' AND wait_event_type='Lock'")
  [[ $waiting == 1 ]] && break
  sleep 0.05
done
printf 'COMMIT;\n\\q\n' >&8
wait "$writer"
wait "$swap"
[[ $waiting == 1 ]] || { echo 'Swap did not wait for check-in'; exit 1; }
echo 'Concurrent swap passed'
