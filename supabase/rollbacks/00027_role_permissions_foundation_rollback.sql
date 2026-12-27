-- Undo 00027_role_permissions_foundation.sql. Run inside one transaction:
--   psql --single-transaction -v ON_ERROR_STOP=1 -f <this file>
-- Back up first. This drops the audit log and every verification decision.
-- Refuses to run if anyone still holds the Role Admin role type, so a rollback
-- can't silently strip super-user access; remove those rows deliberately first
-- (disable trigger guard_last_role_admin for the removal of the last one).
BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.role_assignments ra
      JOIN public.role_types rt ON rt.id = ra.role_type_id
     WHERE rt.code = 'role_admin'
  ) THEN
    RAISE EXCEPTION 'Role Admin assignments exist; remove them before rolling back 00027';
  END IF;
END $$;

DROP TRIGGER IF EXISTS guard_last_role_admin ON public.role_assignments;
DROP TRIGGER IF EXISTS log_role_assignment_change ON public.role_assignments;
DROP TRIGGER IF EXISTS protect_role_verification ON public.role_assignments;
DROP FUNCTION IF EXISTS public.guard_last_role_admin();
DROP FUNCTION IF EXISTS public.log_role_assignment_change();
DROP FUNCTION IF EXISTS public.protect_role_verification();

DROP TABLE IF EXISTS public.role_assignment_audit;
DROP FUNCTION IF EXISTS public.has_my_permission(text);
DROP FUNCTION IF EXISTS public.has_permission(uuid, text);
DROP TABLE IF EXISTS public.role_type_permissions;
DROP TABLE IF EXISTS public.permissions;

DELETE FROM public.role_types WHERE code = 'role_admin';

DROP INDEX IF EXISTS public.idx_role_assignments_verification_status;
ALTER TABLE public.role_assignments
  DROP CONSTRAINT IF EXISTS role_assignments_verification_status_check,
  DROP COLUMN IF EXISTS verified_at,
  DROP COLUMN IF EXISTS verified_by,
  DROP COLUMN IF EXISTS verification_status;

COMMIT;
