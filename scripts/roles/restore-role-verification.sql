-- Undo a reset made by reset-role-verification.sql. DRY-RUN by default.
--
--   psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -v backup=role_reset_YYYYMMDD_HHMMSS \
--        -f scripts/roles/restore-role-verification.sql        (add -v commit=1 to apply)
--
-- Only restores rows that are STILL pending and unchanged since the reset, so a
-- decision made after the reset (an approval, a rejection) is never overwritten.
\set ON_ERROR_STOP on
\if :{?backup}
\else
  \echo 'Missing -v backup=<table in schema audit_backup>'
  \quit
\endif
BEGIN;
SELECT count(*) AS in_backup FROM audit_backup.:"backup";

SELECT set_config('app.role_audit_reason', 'bulk_reset_restore', true);
UPDATE public.role_assignments ra
   SET verification_status = b.verification_status, verified_by = b.verified_by, verified_at = b.verified_at
  FROM audit_backup.:"backup" b
 WHERE ra.id = b.id
   AND ra.verification_status = 'pending'
   AND ra.verified_by IS NULL;

SELECT count(*) AS verified_now FROM public.role_assignments WHERE verification_status = 'verified';
\if :{?commit}
  COMMIT;
  \echo 'COMMITTED'
\else
  ROLLBACK;
  \echo 'DRY RUN: rolled back. Re-run with -v commit=1 to apply.'
\endif
