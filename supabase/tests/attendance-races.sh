# Sourced by the disposable PostgreSQL runner after its local URL check.
# Use a pipe so both competing requests actually wait before check-in commits.
if [[ ${BASH_SOURCE[0]} == "$0" || $0 != *scripts/platform/test-database.sh ]]; then
  echo 'Use scripts/platform/test-database.sh with a disposable localhost database.'
  exit 1
fi
race_sql() {
  psql -X -qAt --dbname="$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 "$@"
}

race_sql <<'SQL'
INSERT INTO auth.users(id,email) VALUES
 ('10000000-0000-4000-8000-000000000001','cancel@youngmuslims.com'),
 ('10000000-0000-4000-8000-000000000002','remove@youngmuslims.com'),
 ('10000000-0000-4000-8000-000000000003','admin@youngmuslims.com');
INSERT INTO role_assignments(user_id,role_type_id)
  SELECT u.id,r.id FROM users u CROSS JOIN role_types r
  WHERE u.email='admin@youngmuslims.com' AND r.code='event_admin';
INSERT INTO conferences(id,name,start_date,end_date,status,published_at)
  VALUES ('20000000-0000-4000-8000-000000000001','Race',current_date,current_date,'published',now());
INSERT INTO sessions(id,conference_id,title,start_at,end_at,check_in_code)
  VALUES ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
    'Race',now(),now()+interval '1 hour','TEST');
INSERT INTO conference_attendees(conference_id,user_id)
  SELECT c.id,u.id FROM conferences c CROSS JOIN users u WHERE u.email IN ('cancel@youngmuslims.com','remove@youngmuslims.com');
INSERT INTO session_signups(session_id,user_id)
  SELECT s.id,a.user_id FROM sessions s JOIN conference_attendees a ON a.conference_id=s.conference_id;
SQL

pipes=$(mktemp -d)
trap 'rm -f "$pipes/in" "$pipes/out"; rmdir "$pipes"' EXIT
mkfifo "$pipes/in" "$pipes/out"
race_sql <"$pipes/in" >"$pipes/out" &
writer_pid=$!
exec 8>"$pipes/in" 9<"$pipes/out"
cat >&8 <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
SELECT check_in_to_session('30000000-0000-4000-8000-000000000001','TEST')->>'success';
SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
SELECT check_in_to_session('30000000-0000-4000-8000-000000000001','TEST')->>'success';
SQL
for guest in cancel remove; do
  read -r -t 10 -u 9 accepted
  [[ $accepted == true ]] || { echo "Check-in failed for $guest"; exit 1; }
done

PGAPPNAME=ym_cancel race_sql <<'SQL' &
SET ROLE authenticated;
SET request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
DO $$ BEGIN
  IF cancel_signup('30000000-0000-4000-8000-000000000001')->>'error'
     IS DISTINCT FROM 'Cannot cancel after checking in' THEN
    RAISE EXCEPTION 'Concurrent cancellation did not preserve check-in';
  END IF;
END $$;
SQL
cancel_pid=$!
PGAPPNAME=ym_remove race_sql <<'SQL' &
SET ROLE authenticated;
SET request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
SELECT remove_attendee('20000000-0000-4000-8000-000000000001',id) FROM users WHERE email='remove@youngmuslims.com';
SQL
remove_pid=$!
for attempt in {1..100}; do
  waiting=$(race_sql -c "SELECT count(*) FROM pg_stat_activity WHERE application_name IN ('ym_cancel','ym_remove') AND wait_event_type='Lock'")
  [[ $waiting == 2 ]] && break
  sleep 0.05
done
printf 'COMMIT;\n\\q\n' >&8
wait "$writer_pid"
wait "$remove_pid"
[[ $waiting == 2 ]] || { echo 'Did not observe both lock waits'; exit 1; }
race_sql <<'SQL'
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM users u WHERE u.email='remove@youngmuslims.com'
    AND (EXISTS (SELECT 1 FROM session_check_ins WHERE user_id=u.id)
      OR EXISTS (SELECT 1 FROM session_signups WHERE user_id=u.id)
      OR EXISTS (SELECT 1 FROM conference_attendees WHERE user_id=u.id))) THEN
    RAISE EXCEPTION 'Removed attendee has residual records';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM session_signups s JOIN session_check_ins c USING(session_id,user_id)
    JOIN users u ON u.id=s.user_id WHERE u.email='cancel@youngmuslims.com') THEN
    RAISE EXCEPTION 'Concurrent cancellation removed a checked-in signup';
  END IF;
END $$;
SQL
wait "$cancel_pid"
echo 'Concurrent check-in tests passed'
