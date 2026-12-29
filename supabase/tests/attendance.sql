-- Run only with the isolated database harness. All data is synthetic.
BEGIN;
CREATE FUNCTION pg_temp.assert(ok boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %', message; END IF; END;
$$;

INSERT INTO auth.users(id,email) VALUES
  ('10000000-0000-4000-8000-000000000001','guest@youngmuslims.com'),
  ('10000000-0000-4000-8000-000000000002','organizer@youngmuslims.com'),
  ('10000000-0000-4000-8000-000000000003','other@youngmuslims.com');
INSERT INTO role_assignments(user_id,role_type_id)
  SELECT u.id,r.id FROM users u CROSS JOIN role_types r
  WHERE u.email='organizer@youngmuslims.com' AND r.code='event_admin';

INSERT INTO conferences(id,name,start_date,end_date,status,published_at) VALUES
  ('20000000-0000-4000-8000-000000000001','Open',current_date,current_date,'published',now()),
  ('20000000-0000-4000-8000-000000000002','Draft',current_date,current_date,'draft',NULL);
INSERT INTO conference_attendees(conference_id,user_id)
  SELECT c.id,u.id FROM conferences c CROSS JOIN users u WHERE u.email='guest@youngmuslims.com';
INSERT INTO sessions(conference_id,title,start_at,end_at,check_in_code)
  SELECT c.id,t.title,now()+t.starts,now()+t.ends,'TEST'
  FROM conferences c CROSS JOIN (VALUES
    ('Live',interval '0',interval '1 hour'),
    ('Grace',interval '-1 hour',interval '0'),
    ('Closed',interval '-2 hours',interval '-60 minutes'),
    ('Later',interval '1 hour',interval '2 hours'),
    ('Walk-in',interval '-3 hours',interval '-2 hours'),
    ('No RSVP',interval '-1 minute',interval '1 hour'),
    ('Blank',interval '-1 minute',interval '1 hour')
  ) t(title,starts,ends) WHERE c.name='Open';
UPDATE sessions SET check_in_code='  ' WHERE title='Blank';
INSERT INTO sessions(conference_id,title,start_at,end_at,check_in_code)
  SELECT id,'Draft',now(),now()+interval '1 hour','TEST' FROM conferences WHERE name='Draft';
INSERT INTO session_signups(session_id,user_id)
  SELECT s.id,u.id FROM sessions s CROSS JOIN users u
  WHERE s.title NOT IN ('Walk-in','No RSVP') AND u.email='guest@youngmuslims.com';
-- A leftover signup alone cannot authorize a removed attendee.
INSERT INTO session_signups(session_id,user_id)
  SELECT s.id,u.id FROM sessions s CROSS JOIN users u
  WHERE s.title='Live' AND u.email='other@youngmuslims.com';
INSERT INTO sessions(conference_id,title,start_at,end_at,is_break)
  SELECT id,'Break',now(),now()+interval '1 hour',true FROM conferences WHERE name='Open';

-- Cache fixture keys before switching to a less privileged role.
SELECT set_config('test.guest',id::text,true) FROM users WHERE email='guest@youngmuslims.com';
SELECT set_config('test.ids',jsonb_object_agg(title,id)::text,true) FROM sessions;
CREATE FUNCTION pg_temp.sid(label text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT (current_setting('test.ids')::jsonb->>label)::uuid;
$$;
CREATE FUNCTION pg_temp.check_in(label text, code text DEFAULT 'TEST') RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.check_in_to_session(pg_temp.sid(label),code);
$$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
SELECT pg_temp.assert(pg_temp.check_in('Live')->>'success'='false','unlinked account denied');
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
SELECT pg_temp.assert(pg_temp.check_in('Live')->>'success'='false','uninvited member denied');
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
SELECT pg_temp.assert(pg_temp.check_in(label)->>'success'='false',label || ' denied')
  FROM unnest(ARRAY['Draft','Later','Closed','No RSVP','Break']) label;
SELECT pg_temp.assert(pg_temp.check_in('Blank','  ')->>'success'='false','empty stored code denied');
SELECT pg_temp.assert(pg_temp.check_in('Live',code)->>'success'='false','invalid code denied')
  FROM unnest(ARRAY[NULL,'','wrong']) code;
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM session_check_ins),'no rejected check-ins persisted');
SELECT pg_temp.assert(pg_temp.check_in('Live','  test ')->>'alreadyCheckedIn'='false','start included');
SELECT pg_temp.assert(pg_temp.check_in('Live')->>'alreadyCheckedIn'='true','retry is idempotent');
SELECT pg_temp.assert(pg_temp.check_in('Grace')->>'success'='true','grace starts at session end');

DO $$ DECLARE label text; BEGIN
  FOREACH label IN ARRAY ARRAY['Live','Closed','Walk-in'] LOOP
    BEGIN
      INSERT INTO session_feedback(session_id,user_id,rating) VALUES(pg_temp.sid(label),get_current_user_id(),5);
      RAISE EXCEPTION 'Unexpected feedback acceptance for %', label;
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
END $$;
INSERT INTO session_feedback(session_id,user_id,rating) VALUES(pg_temp.sid('Grace'),get_current_user_id(),4);
INSERT INTO session_feedback(session_id,user_id,rating) VALUES(pg_temp.sid('Grace'),get_current_user_id(),5)
  ON CONFLICT(session_id,user_id) DO UPDATE SET rating=excluded.rating;
SELECT pg_temp.assert((SELECT rating=5 FROM session_feedback),'rated at end and edited');
DO $$ BEGIN
  UPDATE session_feedback SET session_id=pg_temp.sid('Closed');
  RAISE EXCEPTION 'Unexpected feedback reassignment';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;

SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
INSERT INTO session_check_ins(session_id,user_id) VALUES(pg_temp.sid('Walk-in'),current_setting('test.guest')::uuid);
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
INSERT INTO session_feedback(session_id,user_id,rating) VALUES(pg_temp.sid('Walk-in'),get_current_user_id(),5);
SELECT pg_temp.assert((SELECT count(*)=2 FROM session_feedback),'organizer recorded walk-in can rate');
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
UPDATE sessions SET end_at=now()+interval '1 hour' WHERE id=pg_temp.sid('Grace');
SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
  UPDATE session_feedback SET rating=1 WHERE session_id=pg_temp.sid('Grace');
  RAISE EXCEPTION 'Unexpected edit before the revised end';
EXCEPTION WHEN insufficient_privilege THEN NULL; END $$;
RESET ROLE;
ROLLBACK;
