-- Synthetic browser requests against a disposable PostgreSQL database.
BEGIN;
INSERT INTO auth.users(id,email) VALUES
  ('10000000-0000-4000-8000-000000000001','profile@youngmuslims.com');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
SET LOCAL request.headers = '{}';

-- Onboarding and completion still work without a returned row.
UPDATE users SET phone='original' WHERE id=get_current_user_id();
INSERT INTO user_projects(user_id,project_type_custom) VALUES(get_current_user_id(),'Keep');
INSERT INTO role_assignments(user_id,role_type_custom) VALUES(get_current_user_id(),'Keep');
UPDATE users SET onboarding_completed_at=now() WHERE id=get_current_user_id();
UPDATE users SET profile_completed_at=now() WHERE id=get_current_user_id();

DO $$ BEGIN
  BEGIN
    UPDATE users SET phone='old snapshot', skills='{}' WHERE id=get_current_user_id();
    RAISE EXCEPTION 'Old profile save accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN
    DELETE FROM user_projects WHERE user_id=get_current_user_id();
    RAISE EXCEPTION 'Legacy project removal accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN
    DELETE FROM role_assignments WHERE user_id=get_current_user_id();
    RAISE EXCEPTION 'Legacy role removal accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  PERFORM set_config('request.headers','{"prefer":"resolution=merge-duplicates"}',true);
  BEGIN
    INSERT INTO user_projects(user_id,project_type_custom) VALUES(get_current_user_id(),'Stale');
    RAISE EXCEPTION 'Legacy insert accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN
    UPDATE user_projects SET project_type_custom='Old' WHERE user_id=get_current_user_id();
    RAISE EXCEPTION 'Legacy project update accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;

-- Current client asks for updated_at and uses identity plus version filters.
SET LOCAL request.headers = '{"prefer":"count=exact, return=representation"}';
DO $$ DECLARE
  member uuid := get_current_user_id();
  project public.user_projects%ROWTYPE;
  role_row public.role_assignments%ROWTYPE;
  version timestamptz;
BEGIN
  SELECT * INTO STRICT project FROM user_projects WHERE user_id=member;
  SELECT * INTO STRICT role_row FROM role_assignments WHERE user_id=member;
  SELECT updated_at INTO STRICT version FROM users WHERE id=member AND phone='original';
  UPDATE users SET phone='saved' WHERE id=member AND updated_at=version RETURNING updated_at INTO STRICT version;
  DELETE FROM user_projects WHERE user_id=member AND id=project.id AND updated_at=project.updated_at - interval '1 second';
  IF FOUND THEN RAISE EXCEPTION 'Stale deletion succeeded'; END IF;
  DELETE FROM user_projects WHERE user_id=member AND id=project.id AND updated_at=project.updated_at
    RETURNING updated_at INTO STRICT version;
  DELETE FROM role_assignments WHERE user_id=member AND id=role_row.id AND updated_at=role_row.updated_at
    RETURNING updated_at INTO STRICT version;
END $$;
RESET ROLE;
ROLLBACK;
