-- Send every verified role back to 'pending' (annual recertification, or undoing
-- a mistaken bulk verification). Role Admin (super user) rows are never touched.
-- Backs the affected rows up first; DRY-RUN by default.
--
--   psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f scripts/roles/reset-role-verification.sql
--   add  -v commit=1  to apply.  Undo with scripts/roles/restore-role-verification.sql
--
-- The backup table name is printed; keep it until the reset is confirmed good.
\set ON_ERROR_STOP on
BEGIN;
SELECT 'role_reset_' || to_char(now() AT TIME ZONE 'utc', 'YYYYMMDD_HH24MISS') AS bk \gset

CREATE SCHEMA IF NOT EXISTS audit_backup;
REVOKE ALL ON SCHEMA audit_backup FROM PUBLIC, anon, authenticated;

CREATE TABLE audit_backup.:"bk" AS
SELECT ra.id, ra.verification_status, ra.verified_by, ra.verified_at
  FROM public.role_assignments ra
  JOIN public.role_types rt ON rt.id = ra.role_type_id
 WHERE ra.verification_status = 'verified'
   AND rt.code <> 'role_admin';
REVOKE ALL ON audit_backup.:"bk" FROM PUBLIC, anon, authenticated;

SELECT 'to reset' AS what, count(*) AS rows FROM audit_backup.:"bk";

SELECT set_config('app.role_audit_reason', 'bulk_reset', true);
UPDATE public.role_assignments ra
   SET verification_status = 'pending', verified_by = NULL, verified_at = NULL
  FROM audit_backup.:"bk" b
 WHERE ra.id = b.id;

SELECT 'still verified (should be Role Admins only)' AS what, count(*) AS rows
  FROM public.role_assignments WHERE verification_status = 'verified';

\echo Backup table: audit_backup.:bk
\if :{?commit}
  COMMIT;
  \echo 'COMMITTED'
\else
  ROLLBACK;
  \echo 'DRY RUN: rolled back (the backup table was rolled back too). Re-run with -v commit=1 to apply.'
\endif
