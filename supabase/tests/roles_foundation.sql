\set ON_ERROR_STOP on
-- Regression tests for 00027_role_permissions_foundation.sql.
-- Run by scripts/platform/test-database.sh against an EMPTY disposable local
-- database after bootstrap + migrations + seed. Rolls back; leaves nothing.
BEGIN;
CREATE FUNCTION pg_temp.assert(ok boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %', message; END IF; END;
$$;
-- Run a statement and report whether it raised SQLSTATE `code` (or any error if NULL).
CREATE FUNCTION pg_temp.raises(stmt text, code text DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE stmt;
  RETURN false;
EXCEPTION WHEN OTHERS THEN
  RETURN code IS NULL OR SQLSTATE = code;
END;
$$;
CREATE FUNCTION pg_temp.act_as(uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', uid::text, true);
END;
$$;

-- Synthetic identities (the auth trigger creates the public.users profiles).
INSERT INTO auth.users(id,email) VALUES
  ('20000000-0000-4000-8000-000000000001','member@youngmuslims.com'),
  ('20000000-0000-4000-8000-000000000002','superone@youngmuslims.com'),
  ('20000000-0000-4000-8000-000000000003','supertwo@youngmuslims.com'),
  ('20000000-0000-4000-8000-000000000004','eventadmin@youngmuslims.com'),
  ('20000000-0000-4000-8000-000000000005','other@youngmuslims.com');

CREATE TEMP TABLE ids AS
SELECT
  (SELECT id FROM public.users WHERE email='member@youngmuslims.com')      AS member,
  (SELECT id FROM public.users WHERE email='superone@youngmuslims.com')    AS super1,
  (SELECT id FROM public.users WHERE email='supertwo@youngmuslims.com')    AS super2,
  (SELECT id FROM public.users WHERE email='eventadmin@youngmuslims.com')  AS evadmin,
  (SELECT id FROM public.users WHERE email='other@youngmuslims.com')       AS other,
  (SELECT id FROM public.role_types WHERE code='role_admin')               AS t_admin,
  (SELECT id FROM public.role_types WHERE code='event_admin')              AS t_event,
  (SELECT id FROM public.role_types WHERE code='nnc')                      AS t_nnc,
  (SELECT id FROM public.role_types WHERE code='rc')                       AS t_rc,
  (SELECT id FROM public.role_types WHERE code='ct_member')                AS t_ct;
GRANT SELECT ON ids TO authenticated, anon, service_role;

-- ---------------------------------------------------------------------------
-- Schema + seed
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert((SELECT t_admin FROM ids) IS NOT NULL, 'role_admin role type exists');
SELECT pg_temp.assert((SELECT category::text FROM public.role_types WHERE code='role_admin')='system', 'role_admin is a system role');
SELECT pg_temp.assert(EXISTS(SELECT 1 FROM public.role_type_permissions rtp
  JOIN public.permissions p ON p.id=rtp.permission_id JOIN public.role_types rt ON rt.id=rtp.role_type_id
  WHERE rt.code='event_admin' AND p.code='conference.manage'), 'event_admin confers conference.manage');
SELECT pg_temp.assert(EXISTS(SELECT 1 FROM public.role_type_permissions rtp
  JOIN public.permissions p ON p.id=rtp.permission_id JOIN public.role_types rt ON rt.id=rtp.role_type_id
  WHERE rt.code='role_admin' AND p.code='roles.assign_any'), 'role_admin confers roles.assign_any');
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.role_type_permissions rtp
  JOIN public.role_types rt ON rt.id=rtp.role_type_id WHERE rt.code NOT IN ('event_admin','role_admin')),
  'no ordinary role confers any permission yet');

-- Server-side (owner/service) provisioning of fixtures. current_user is the
-- migration owner here, so the member-facing guard does not constrain it.
INSERT INTO public.role_assignments(user_id, role_type_id, start_date, verification_status, verified_at)
SELECT super1, t_admin, '2026-01-01', 'verified', now() FROM ids;
INSERT INTO public.role_assignments(user_id, role_type_id, start_date)
SELECT evadmin, t_event, '2026-01-01' FROM ids;   -- default: pending

SELECT pg_temp.assert((SELECT verification_status FROM public.role_assignments
  WHERE user_id=(SELECT evadmin FROM ids))='pending', 'new role defaults to pending');

-- ---------------------------------------------------------------------------
-- has_permission
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(public.has_permission((SELECT super1 FROM ids),'roles.assign_any'), 'verified Role Admin has roles.assign_any');
SELECT pg_temp.assert(NOT public.has_permission((SELECT super1 FROM ids),'conference.manage'), 'Role Admin does not imply conference.manage');
SELECT pg_temp.assert(NOT public.has_permission((SELECT evadmin FROM ids),'conference.manage'), 'PENDING Event Admin has no permission via has_permission');
SELECT pg_temp.assert(public.is_event_admin((SELECT evadmin FROM ids)), 'is_event_admin still ignores status (no behaviour change yet)');
SELECT pg_temp.assert(NOT public.has_permission((SELECT member FROM ids),'conference.manage'), 'user with no role has no permission');
SELECT pg_temp.assert(NOT public.has_permission((SELECT super1 FROM ids),'no.such.permission'), 'unknown permission is false');

UPDATE public.role_assignments SET verification_status='verified', verified_by=(SELECT super1 FROM ids), verified_at=now()
 WHERE user_id=(SELECT evadmin FROM ids);
SELECT pg_temp.assert(public.has_permission((SELECT evadmin FROM ids),'conference.manage'), 'verified Event Admin has conference.manage');
SELECT pg_temp.assert(public.has_permission((SELECT evadmin FROM ids),'conference.manage') = public.is_event_admin((SELECT evadmin FROM ids)), 'parity: has_permission = is_event_admin once verified');

UPDATE public.role_assignments SET end_date = CURRENT_DATE - 1 WHERE user_id=(SELECT evadmin FROM ids);
SELECT pg_temp.assert(NOT public.has_permission((SELECT evadmin FROM ids),'conference.manage'), 'expired role confers nothing');
UPDATE public.role_assignments SET end_date = NULL, is_active = false WHERE user_id=(SELECT evadmin FROM ids);
SELECT pg_temp.assert(NOT public.has_permission((SELECT evadmin FROM ids),'conference.manage'), 'inactive role confers nothing');
UPDATE public.role_assignments SET is_active = true WHERE user_id=(SELECT evadmin FROM ids);
UPDATE public.role_assignments SET verification_status='rejected' WHERE user_id=(SELECT evadmin FROM ids);
SELECT pg_temp.assert(NOT public.has_permission((SELECT evadmin FROM ids),'conference.manage'), 'rejected role confers nothing');

SELECT pg_temp.assert(NOT has_function_privilege('anon','public.has_permission(uuid,text)','EXECUTE'), 'anon cannot call has_permission');
SELECT pg_temp.assert(NOT has_function_privilege('anon','public.has_my_permission(text)','EXECUTE'), 'anon cannot call has_my_permission');
SELECT pg_temp.assert(has_function_privilege('authenticated','public.has_my_permission(text)','EXECUTE'), 'members can call has_my_permission');

-- ---------------------------------------------------------------------------
-- Member-facing guard (acting as an authenticated member)
-- ---------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('20000000-0000-4000-8000-000000000001');
SELECT pg_temp.assert(public.get_current_user_id() = (SELECT member FROM ids), 'impersonation resolves to the member');
SELECT pg_temp.assert(public.has_my_permission('conference.manage') = false, 'member has_my_permission false');

-- A member's own claim is always pending, even if they ask for verified.
INSERT INTO public.role_assignments(user_id, role_type_id, start_date, verification_status, verified_by, verified_at)
SELECT member, t_nnc, '2026-02-01', 'verified', member, now() FROM ids;
SELECT pg_temp.assert((SELECT verification_status FROM public.role_assignments
  WHERE user_id=(SELECT member FROM ids) AND role_type_id=(SELECT t_nnc FROM ids))='pending', 'self-inserted verified is forced to pending');
SELECT pg_temp.assert((SELECT verified_by IS NULL AND verified_at IS NULL FROM public.role_assignments
  WHERE user_id=(SELECT member FROM ids) AND role_type_id=(SELECT t_nnc FROM ids)), 'self-inserted verification fields are cleared');

-- A member cannot touch verification fields on their own row.
SELECT pg_temp.assert(pg_temp.raises(format($q$UPDATE public.role_assignments SET verification_status='verified' WHERE user_id=%L$q$, (SELECT member FROM ids)), '42501'), 'member cannot self-verify');
SELECT pg_temp.assert(pg_temp.raises(format($q$UPDATE public.role_assignments SET verified_by=%L WHERE user_id=%L$q$, (SELECT member FROM ids), (SELECT member FROM ids)), '42501'), 'member cannot set verified_by');
SELECT pg_temp.assert(pg_temp.raises(format($q$UPDATE public.role_assignments SET verified_at=now() WHERE user_id=%L$q$, (SELECT member FROM ids)), '42501'), 'member cannot set verified_at');
SELECT pg_temp.assert(pg_temp.raises(format($q$UPDATE public.role_assignments SET verification_status='rejected' WHERE user_id=%L$q$, (SELECT member FROM ids)), '42501'), 'member cannot self-reject either');
-- Ordinary edits to their own pending claim still work.
UPDATE public.role_assignments SET notes='my note', end_date=NULL WHERE user_id=(SELECT member FROM ids);
SELECT pg_temp.assert((SELECT notes FROM public.role_assignments WHERE user_id=(SELECT member FROM ids))='my note', 'member can edit notes on own claim');
RESET ROLE;

-- An approver (modelled here with owner privileges) verifies the member's NNC claim.
UPDATE public.role_assignments SET verification_status='verified', verified_by=(SELECT super1 FROM ids), verified_at=now()
 WHERE user_id=(SELECT member FROM ids) AND role_type_id=(SELECT t_nnc FROM ids);

SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('20000000-0000-4000-8000-000000000001');
-- Editing harmless fields keeps verification.
UPDATE public.role_assignments SET notes='updated note', start_date='2026-03-01' WHERE user_id=(SELECT member FROM ids);
SELECT pg_temp.assert((SELECT verification_status FROM public.role_assignments WHERE user_id=(SELECT member FROM ids))='verified', 'notes/date edits keep verification');
-- An unchanged upsert-style update keeps it too.
UPDATE public.role_assignments SET role_type_id=role_type_id WHERE user_id=(SELECT member FROM ids);
SELECT pg_temp.assert((SELECT verification_status FROM public.role_assignments WHERE user_id=(SELECT member FROM ids))='verified', 'no-op update keeps verification');
-- Retyping a verified role to a higher one drops it back to pending.
UPDATE public.role_assignments SET role_type_id=(SELECT t_rc FROM ids) WHERE user_id=(SELECT member FROM ids);
SELECT pg_temp.assert((SELECT verification_status FROM public.role_assignments WHERE user_id=(SELECT member FROM ids))='pending', 'retyping a verified role re-pends it');
SELECT pg_temp.assert((SELECT verified_by IS NULL AND verified_at IS NULL FROM public.role_assignments WHERE user_id=(SELECT member FROM ids)), 'retyped role loses verifier and timestamp');
-- A system role still cannot be self-granted (00001/00026 policies unchanged).
SELECT pg_temp.assert(pg_temp.raises(format($q$INSERT INTO public.role_assignments(user_id,role_type_id) VALUES (%L,%L)$q$, (SELECT member FROM ids), (SELECT t_admin FROM ids)), '42501'), 'member cannot self-grant Role Admin');
RESET ROLE;

-- ---------------------------------------------------------------------------
-- permissions tables: read-only to members
-- ---------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('20000000-0000-4000-8000-000000000001');
SELECT pg_temp.assert((SELECT count(*) FROM public.permissions) >= 2, 'members can read the permission catalog');
SELECT pg_temp.assert(pg_temp.raises($q$INSERT INTO public.permissions(code) VALUES ('hack.me')$q$, '42501'), 'members cannot add permissions');
SELECT pg_temp.assert(pg_temp.raises($q$DELETE FROM public.permissions$q$, '42501'), 'members cannot delete permissions');
SELECT pg_temp.assert(pg_temp.raises(format($q$INSERT INTO public.role_type_permissions(role_type_id,permission_id) SELECT %L, id FROM public.permissions LIMIT 1$q$, (SELECT t_ct FROM ids)), '42501'), 'members cannot map permissions to roles');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.assert(pg_temp.raises($q$SELECT * FROM public.permissions$q$, '42501'), 'anon cannot read permissions');
RESET ROLE;

-- ---------------------------------------------------------------------------
-- audit log
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert((SELECT count(*) FROM public.role_assignment_audit WHERE action='INSERT') >= 3, 'inserts are audited');
SELECT pg_temp.assert(EXISTS(SELECT 1 FROM public.role_assignment_audit
  WHERE action='UPDATE' AND new_row->>'verification_status'='verified' AND old_row->>'verification_status'='pending'), 'verification changes are audited with old and new');
-- No-op updates add nothing.
SELECT count(*) AS before_noop FROM public.role_assignment_audit \gset
UPDATE public.role_assignments SET role_type_id=role_type_id;
SELECT pg_temp.assert((SELECT count(*) FROM public.role_assignment_audit)=:before_noop, 'no-op updates are not audited');
-- Deletes are audited.
INSERT INTO public.role_assignments(user_id, role_type_id) SELECT other, t_ct FROM ids;
DELETE FROM public.role_assignments WHERE user_id=(SELECT other FROM ids);
SELECT pg_temp.assert(EXISTS(SELECT 1 FROM public.role_assignment_audit
  WHERE action='DELETE' AND target_user_id=(SELECT other FROM ids)), 'deletes are audited');

-- Members cannot read or write the audit log; a Role Admin can read it.
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('20000000-0000-4000-8000-000000000001');
SELECT pg_temp.assert((SELECT count(*) FROM public.role_assignment_audit)=0, 'members see no audit rows');
SELECT pg_temp.assert(pg_temp.raises($q$INSERT INTO public.role_assignment_audit(action) VALUES ('INSERT')$q$, '42501'), 'members cannot forge audit rows');
SELECT pg_temp.assert(pg_temp.raises($q$DELETE FROM public.role_assignment_audit$q$, '42501'), 'members cannot delete audit rows');
SELECT pg_temp.assert(pg_temp.raises($q$UPDATE public.role_assignment_audit SET note='x'$q$, '42501'), 'members cannot alter audit rows');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('20000000-0000-4000-8000-000000000002');
SELECT pg_temp.assert(public.has_my_permission('roles.assign_any'), 'Role Admin resolves via has_my_permission');
SELECT pg_temp.assert((SELECT count(*) FROM public.role_assignment_audit) > 0, 'Role Admin can read the audit log');
SELECT pg_temp.assert(pg_temp.raises($q$DELETE FROM public.role_assignment_audit$q$, '42501'), 'even a Role Admin cannot delete audit rows');
RESET ROLE;

-- ---------------------------------------------------------------------------
-- last Role Admin guard
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(pg_temp.raises(format($q$DELETE FROM public.role_assignments WHERE user_id=%L AND role_type_id=%L$q$, (SELECT super1 FROM ids), (SELECT t_admin FROM ids)), '23514'), 'last Role Admin cannot be deleted');
SELECT pg_temp.assert(pg_temp.raises(format($q$UPDATE public.role_assignments SET is_active=false WHERE user_id=%L AND role_type_id=%L$q$, (SELECT super1 FROM ids), (SELECT t_admin FROM ids)), '23514'), 'last Role Admin cannot be deactivated');
SELECT pg_temp.assert(pg_temp.raises(format($q$UPDATE public.role_assignments SET end_date=CURRENT_DATE-1 WHERE user_id=%L AND role_type_id=%L$q$, (SELECT super1 FROM ids), (SELECT t_admin FROM ids)), '23514'), 'last Role Admin cannot be expired');
SELECT pg_temp.assert(pg_temp.raises(format($q$UPDATE public.role_assignments SET verification_status='pending' WHERE user_id=%L AND role_type_id=%L$q$, (SELECT super1 FROM ids), (SELECT t_admin FROM ids)), '23514'), 'last Role Admin cannot be un-verified');
SELECT pg_temp.assert(pg_temp.raises(format($q$UPDATE public.role_assignments SET role_type_id=%L WHERE user_id=%L AND role_type_id=%L$q$, (SELECT t_ct FROM ids), (SELECT super1 FROM ids), (SELECT t_admin FROM ids)), '23514'), 'last Role Admin cannot be retyped');
SELECT pg_temp.assert(pg_temp.raises(format($q$DELETE FROM public.users WHERE id=%L$q$, (SELECT super1 FROM ids)), '23514'), 'deleting the last Role Admin user is blocked');
-- Harmless edits to the last Role Admin are fine.
UPDATE public.role_assignments SET notes='note' WHERE user_id=(SELECT super1 FROM ids) AND role_type_id=(SELECT t_admin FROM ids);
SELECT pg_temp.assert(true, 'harmless edit to last Role Admin allowed');
-- With a second verified Role Admin, one can go.
INSERT INTO public.role_assignments(user_id, role_type_id, verification_status, verified_at)
SELECT super2, t_admin, 'verified', now() FROM ids;
DELETE FROM public.role_assignments WHERE user_id=(SELECT super1 FROM ids) AND role_type_id=(SELECT t_admin FROM ids);
SELECT pg_temp.assert(NOT EXISTS(SELECT 1 FROM public.role_assignments WHERE user_id=(SELECT super1 FROM ids) AND role_type_id=(SELECT t_admin FROM ids)), 'a Role Admin can be removed while another remains');
-- ...but now super2 is the last one again.
SELECT pg_temp.assert(pg_temp.raises(format($q$DELETE FROM public.role_assignments WHERE user_id=%L AND role_type_id=%L$q$, (SELECT super2 FROM ids), (SELECT t_admin FROM ids)), '23514'), 'the remaining Role Admin is protected');
-- A pending (unverified) Role Admin row does not count as a second admin.
INSERT INTO public.role_assignments(user_id, role_type_id) SELECT other, t_admin FROM ids;   -- pending
SELECT pg_temp.assert(pg_temp.raises(format($q$DELETE FROM public.role_assignments WHERE user_id=%L AND role_type_id=%L$q$, (SELECT super2 FROM ids), (SELECT t_admin FROM ids)), '23514'), 'pending Role Admin does not count as a replacement');

ROLLBACK;
\echo Role foundation (00027) assertions passed.
