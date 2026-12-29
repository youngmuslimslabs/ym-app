-- Disposable test database only. No production or copied member data.
BEGIN;
CREATE FUNCTION pg_temp.assert(ok boolean, reason text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION '%', reason; END IF; END $$;
INSERT INTO auth.users(id,email) VALUES
  ('51000000-0000-4000-8000-000000000001','ordinary@youngmuslims.com'),
  ('51000000-0000-4000-8000-000000000002','organizer@youngmuslims.com'),
  ('51000000-0000-4000-8000-000000000003','unlinked@youngmuslims.com');
UPDATE users SET auth_id=NULL WHERE email='unlinked@youngmuslims.com';
UPDATE users SET phone='5550100', personal_email='synthetic@example.org', date_of_birth='2000-01-01',
  ethnicity='Sample' WHERE email='organizer@youngmuslims.com';
INSERT INTO role_assignments(user_id,role_type_id)
  SELECT u.id,r.id FROM users u CROSS JOIN role_types r
  WHERE u.email='organizer@youngmuslims.com' AND r.code='event_admin';
INSERT INTO user_projects(user_id,project_type_custom) SELECT id,'Example' FROM users WHERE email='organizer@youngmuslims.com';
INSERT INTO memberships(user_id) SELECT id FROM users WHERE email='organizer@youngmuslims.com';

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='51000000-0000-4000-8000-000000000003';
SELECT pg_temp.assert(NOT is_authenticated() AND get_current_user_id() IS NULL, 'unlinked account recognized');
SELECT pg_temp.assert(NOT EXISTS(SELECT FROM users) AND NOT EXISTS(SELECT FROM role_assignments)
  AND NOT EXISTS(SELECT FROM memberships) AND NOT EXISTS(SELECT FROM user_projects)
  AND NOT EXISTS(SELECT FROM role_types), 'unlinked account can read directory data');

SET LOCAL request.jwt.claim.sub='51000000-0000-4000-8000-000000000001';
SELECT pg_temp.assert(is_authenticated() AND NOT is_event_admin(get_current_user_id()),'expected ordinary member');
SELECT pg_temp.assert(EXISTS(SELECT FROM users WHERE email='organizer@youngmuslims.com'
  AND phone='5550100' AND personal_email='synthetic@example.org' AND date_of_birth='2000-01-01'
  AND ethnicity='Sample'), 'current contact visibility changed');
SELECT pg_temp.assert(EXISTS(SELECT FROM memberships) AND EXISTS(SELECT FROM user_projects)
  AND EXISTS(SELECT FROM role_assignments), 'directory details unavailable');
DO $$ BEGIN
  UPDATE users SET phone='changed' WHERE email='organizer@youngmuslims.com';
  IF FOUND THEN RAISE EXCEPTION 'Member edited another profile'; END IF;
  DELETE FROM role_assignments WHERE user_id <> get_current_user_id();
  IF FOUND THEN RAISE EXCEPTION 'Member removed another role'; END IF;
  BEGIN
    INSERT INTO role_assignments(user_id,role_type_id)
      SELECT get_current_user_id(),id FROM role_types WHERE code='event_admin';
    RAISE EXCEPTION 'Ordinary member granted an admin role';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

SET LOCAL request.jwt.claim.sub='51000000-0000-4000-8000-000000000002';
SELECT pg_temp.assert(is_event_admin(get_current_user_id()), 'expected organizer');
DO $$ BEGIN
  UPDATE users SET phone='changed' WHERE email='ordinary@youngmuslims.com';
  IF FOUND THEN RAISE EXCEPTION 'Event admin edited another profile'; END IF;
  DELETE FROM role_assignments WHERE user_id=get_current_user_id();
  IF FOUND THEN RAISE EXCEPTION 'Event admin removed own protected role'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
