-- Synthetic data for the isolated test harness.
BEGIN;
CREATE FUNCTION pg_temp.assert(ok boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %', message; END IF; END;
$$;
INSERT INTO auth.users(id,email) VALUES
  ('10000000-0000-4000-8000-000000000001','guest@youngmuslims.com'),
  ('10000000-0000-4000-8000-000000000002','organizer@youngmuslims.com');
INSERT INTO role_assignments(user_id,role_type_id)
  SELECT u.id,r.id FROM users u CROSS JOIN role_types r
  WHERE u.email='organizer@youngmuslims.com' AND r.code='event_admin';

INSERT INTO conferences(id,name,start_date,end_date,status,published_at) VALUES
  ('20000000-0000-4000-8000-000000000001','Open',current_date,current_date,'published',now()),
  ('20000000-0000-4000-8000-000000000002','Draft',current_date,current_date,'draft',NULL);
INSERT INTO conference_attendees(conference_id,user_id)
  SELECT c.id,u.id FROM conferences c CROSS JOIN users u WHERE u.email='guest@youngmuslims.com';
INSERT INTO sessions(conference_id,title,start_at,end_at,check_in_code)
  SELECT id,name,now(),now()+interval '1 hour','TEST' FROM conferences;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
SELECT pg_temp.assert((SELECT count(*)=1 FROM (
  SELECT id,conference_id,start_at,end_at,title,description,speaker,room,is_break,capacity,created_at,updated_at
    FROM sessions
) public_schedule),'attendee reads published schedule');
SELECT pg_temp.assert(NOT has_column_privilege(current_user,'sessions','check_in_code','SELECT'),
  'attendee cannot read codes');
SELECT pg_temp.assert(NOT has_column_privilege('anon','sessions','check_in_code','SELECT'),
  'anonymous role has no code grant');
SELECT pg_temp.assert(NOT has_function_privilege('anon','public.admin_conference_sessions(uuid)','EXECUTE'),
  'anonymous cannot call admin RPC');
DO $$ BEGIN
  BEGIN
    PERFORM * FROM sessions;
    RAISE EXCEPTION 'Unexpected full row access';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM id FROM sessions WHERE check_in_code='TEST';
    RAISE EXCEPTION 'Unexpected code filter access';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM * FROM admin_conference_sessions('20000000-0000-4000-8000-000000000001');
    RAISE EXCEPTION 'Unexpected access to admin RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT pg_temp.assert((signup_for_session(id)->>'success')::boolean, 'signup works') FROM sessions;
SELECT pg_temp.assert((check_in_to_session(id,'test')->>'success')::boolean, 'code validation works') FROM sessions;

SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
INSERT INTO sessions(conference_id,title,start_at,end_at,check_in_code)
  VALUES('20000000-0000-4000-8000-000000000002','Added',now(),now()+interval '1 hour','FIRST')
  RETURNING id;
UPDATE sessions SET check_in_code='SECOND' WHERE title='Added';
SELECT pg_temp.assert((SELECT count(*)=2 AND count(*) FILTER (WHERE check_in_code='SECOND')=1
  FROM admin_conference_sessions('20000000-0000-4000-8000-000000000002')),
  'organizer reads edited codes only in the requested conference');
DELETE FROM sessions WHERE title='Added';
SELECT pg_temp.assert((SELECT count(*)=1 FROM admin_conference_sessions('20000000-0000-4000-8000-000000000002')),
  'organizer can delete draft session');
RESET ROLE;
ROLLBACK;
