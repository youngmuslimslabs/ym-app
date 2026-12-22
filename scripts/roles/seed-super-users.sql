-- Grant the two Role Admin (super user) roles. Idempotent; DRY-RUN by default.
--
--   psql "$DATABASE_URL" -X --single-transaction -v ON_ERROR_STOP=1 \
--        -v akib_email='...' -v omar_email='...' -f scripts/roles/seed-super-users.sql
--   add  -v commit=1  to actually apply (otherwise the transaction is rolled back)
--
-- Emails are passed on the command line and never committed. Matching is
-- case-insensitive on users.email. A person who has not signed in yet is fine:
-- the role is keyed on users.id, and claim-user links their login later.
\set ON_ERROR_STOP on
\if :{?akib_email}
\else
  \echo 'Missing -v akib_email=...'
  \quit
\endif
\if :{?omar_email}
\else
  \echo 'Missing -v omar_email=...'
  \quit
\endif

BEGIN;
SELECT set_config('role_seed.akib', lower(:'akib_email'), true),
       set_config('role_seed.omar', lower(:'omar_email'), true);

DO $$
DECLARE
  v_missing text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.role_types WHERE code = 'role_admin') THEN
    RAISE EXCEPTION 'role_admin role type missing: apply migration 00027 first';
  END IF;
  SELECT string_agg(e, ', ') INTO v_missing
    FROM unnest(ARRAY[current_setting('role_seed.akib'), current_setting('role_seed.omar')]) e
   WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE lower(u.email) = e);
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'No users row for: % (run the Google Workspace user sync first)', v_missing;
  END IF;
END $$;

SELECT 'before' AS stage, u.email, ra.verification_status
  FROM public.role_assignments ra
  JOIN public.role_types rt ON rt.id = ra.role_type_id AND rt.code = 'role_admin'
  JOIN public.users u ON u.id = ra.user_id;

SELECT set_config('app.role_audit_reason', 'seed_super_users', true);
INSERT INTO public.role_assignments (user_id, role_type_id, start_date, verification_status, verified_at)
SELECT u.id, rt.id, CURRENT_DATE, 'verified', now()
  FROM public.users u
  CROSS JOIN public.role_types rt
 WHERE rt.code = 'role_admin'
   AND lower(u.email) IN (current_setting('role_seed.akib'), current_setting('role_seed.omar'))
   AND NOT EXISTS (
     SELECT 1 FROM public.role_assignments x
      WHERE x.user_id = u.id AND x.role_type_id = rt.id AND x.is_active
        AND (x.end_date IS NULL OR x.end_date >= CURRENT_DATE));

-- An existing but unverified Role Admin row for either person is verified too.
UPDATE public.role_assignments ra
   SET verification_status = 'verified', verified_at = now()
  FROM public.role_types rt, public.users u
 WHERE rt.code = 'role_admin' AND ra.role_type_id = rt.id AND u.id = ra.user_id
   AND lower(u.email) IN (current_setting('role_seed.akib'), current_setting('role_seed.omar'))
   AND ra.verification_status <> 'verified' AND ra.is_active;

SELECT 'after' AS stage, u.email, ra.verification_status
  FROM public.role_assignments ra
  JOIN public.role_types rt ON rt.id = ra.role_type_id AND rt.code = 'role_admin'
  JOIN public.users u ON u.id = ra.user_id;

\if :{?commit}
  COMMIT;
  \echo 'COMMITTED'
\else
  ROLLBACK;
  \echo 'DRY RUN: rolled back. Re-run with -v commit=1 to apply.'
\endif
