-- Run in a fresh PostgreSQL 17 connection. Catalog only. No member rows.
-- This contract matches the policies through 00026. Review intentional
-- changes (including the separate role approval work) before updating it.
BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '10s';

DO $check$
DECLARE
  relation text;
  signature text;
  own_profile constant text := '(auth_id = auth.uid())';
  own_row constant text := '(user_id = public.get_current_user_id())';
  linked constant text := 'public.is_authenticated()';
  own_role constant text := $policy$((user_id = public.get_current_user_id()) AND (NOT (EXISTS ( SELECT 1 FROM public.role_types rt WHERE ((rt.id = role_assignments.role_type_id) AND (rt.category = 'system'::public.role_category))))))$policy$;
  drift text;
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'Browser role bypasses row security';
  END IF;

  FOREACH relation IN ARRAY ARRAY['users','memberships','user_projects','role_assignments','role_types'] LOOP
    IF NOT EXISTS (SELECT FROM pg_class
      WHERE oid=to_regclass('public.' || relation) AND relrowsecurity
        AND pg_get_userbyid(relowner) NOT IN ('anon','authenticated')
        AND has_table_privilege('authenticated',oid,'SELECT')) THEN
      RAISE EXCEPTION 'Review directory relation and grants: %', relation;
    END IF;
  END LOOP;

  IF EXISTS (SELECT FROM pg_policies WHERE schemaname='public'
    AND tablename IN ('users','memberships','user_projects','role_assignments','role_types')
    AND (permissive <> 'PERMISSIVE' OR roles <> ARRAY['public']::name[])) THEN
    RAISE EXCEPTION 'Review directory policy mode and target roles';
  END IF;

  -- Compare both directions. A second permissive policy can widen a correct one.
  WITH expected(tbl,op,predicate,check_expr) AS (
    VALUES ('users','SELECT',linked,NULL), ('users','SELECT',own_profile,NULL),
           ('users','UPDATE',own_profile,NULL), ('role_types','SELECT',linked,NULL),
           ('role_assignments','SELECT',linked,NULL), ('role_assignments','SELECT',own_row,NULL),
           ('role_assignments','INSERT',NULL,own_role), ('role_assignments','UPDATE',own_role,own_role),
           ('role_assignments','DELETE',own_role,NULL)
    UNION ALL
    SELECT t,op,predicate,check_expr FROM unnest(ARRAY['memberships','user_projects']) t
    CROSS JOIN (VALUES ('SELECT',linked,NULL), ('SELECT',own_row,NULL),
                       ('INSERT',NULL,own_row), ('UPDATE',own_row,NULL), ('DELETE',own_row,NULL))
      AS rows(op,predicate,check_expr)
  ), actual AS (
    SELECT tablename::text,cmd,regexp_replace(qual,'[[:space:]]+',' ','g'),
           regexp_replace(with_check,'[[:space:]]+',' ','g')
    FROM pg_policies WHERE schemaname='public' AND tablename IN (SELECT tbl FROM expected)
  ), mismatch AS (
    (SELECT * FROM expected EXCEPT ALL SELECT * FROM actual)
    UNION ALL (SELECT * FROM actual EXCEPT ALL SELECT * FROM expected)
  )
  SELECT string_agg(DISTINCT tbl || ' ' || op, ', ') INTO drift FROM mismatch;
  IF drift IS NOT NULL THEN RAISE EXCEPTION 'Directory policies differ: %', drift; END IF;

  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=to_regprocedure('public.is_authenticated()')
    AND prosecdef AND provolatile='s' AND proconfig=ARRAY['search_path=public']
    AND trim(regexp_replace(prosrc,'[[:space:]]+',' ','g')) =
      $body$SELECT EXISTS ( SELECT 1 FROM public.users WHERE auth_id = auth.uid() AND lower(email) LIKE '%@youngmuslims.com' );$body$)
  THEN RAISE EXCEPTION 'Review the linked member check from 00026'; END IF;

  IF NOT EXISTS (SELECT FROM pg_proc WHERE oid=to_regprocedure('public.get_current_user_id()')
    AND prosecdef AND proconfig=ARRAY['search_path=public']
    AND trim(regexp_replace(prosrc,'[[:space:]]+',' ','g')) =
      'SELECT id FROM public.users WHERE auth_id = auth.uid();')
  THEN RAISE EXCEPTION 'Review the member identity lookup'; END IF;

  -- tgtype 19 means a row-level BEFORE UPDATE trigger. Reject partial guards.
  IF NOT EXISTS (SELECT FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
    WHERE tgrelid='public.users'::regclass AND tgname='protect_user_identity'
      AND tgenabled IN ('O','A') AND tgtype=19 AND tgqual IS NULL AND tgattr=''::int2vector
      AND p.oid=to_regprocedure('public.protect_user_identity()') AND NOT p.prosecdef
      AND trim(regexp_replace(prosrc,'[[:space:]]+',' ','g')) =
        $body$BEGIN IF current_user IN ('anon', 'authenticated') AND ( NEW.id IS DISTINCT FROM OLD.id OR NEW.auth_id IS DISTINCT FROM OLD.auth_id OR NEW.email IS DISTINCT FROM OLD.email OR NEW.claimed_at IS DISTINCT FROM OLD.claimed_at ) THEN RAISE EXCEPTION 'Login identity fields are managed by the server' USING ERRCODE = '42501'; END IF; RETURN NEW; END;$body$)
  THEN RAISE EXCEPTION 'Review the identity trigger from 00026'; END IF;

  FOREACH signature IN ARRAY ARRAY['signup_for_session(uuid)','cancel_signup(uuid)',
    'check_in_to_session(uuid,text)','remove_attendee(uuid,uuid)','publish_conference(uuid)'] LOOP
    IF has_function_privilege('anon','public.' || signature,'EXECUTE') OR
       NOT has_function_privilege('authenticated','public.' || signature,'EXECUTE') THEN
      RAISE EXCEPTION 'Review RPC grants: %', signature;
    END IF;
  END LOOP;
END
$check$;
SELECT 'Directory catalog checks passed' AS result;
ROLLBACK;
