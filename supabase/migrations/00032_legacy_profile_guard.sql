-- Compatibility gate for pre-#158 browser tabs. The legacy save always
-- starts with a users PATCH and never requests returned rows. It can also
-- have a role or project write in flight when the migration commits.
--
-- #158 selects the resulting version on every mutation, which PostgREST
-- expresses as Prefer: return=representation. This header distinguishes
-- clients. It is NOT authorization or proof of a version match. Keep RLS
-- and the current client's explicit id, owner and updated_at predicates.
BEGIN;
CREATE FUNCTION public.reject_legacy_profile_save()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE
  headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  owner_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'users' THEN
    owner_id := OLD.id;
  ELSIF TG_OP = 'INSERT' THEN
    owner_id := NEW.user_id;
  ELSE
    owner_id := OLD.user_id;
  END IF;
  IF current_user = 'authenticated' AND headers IS NOT NULL
     AND coalesce(headers->>'prefer', '') !~* '(^|,)[[:space:]]*return=representation[[:space:]]*(,|$)'
     AND EXISTS (
       SELECT 1 FROM public.users
       WHERE id = owner_id AND auth_id = auth.uid() AND onboarding_completed_at IS NOT NULL
     ) THEN
    RAISE SQLSTATE 'PT409' USING MESSAGE = 'Reload the app before saving your profile.';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

-- Leave onboarding completion, login, profile completion and server sync alone.
CREATE TRIGGER require_current_profile_client
  BEFORE UPDATE OF phone, personal_email, ethnicity, date_of_birth, education_level, education, skills
  ON public.users FOR EACH ROW EXECUTE FUNCTION public.reject_legacy_profile_save();
CREATE TRIGGER require_current_profile_client
  BEFORE INSERT OR UPDATE OR DELETE ON public.role_assignments
  FOR EACH ROW EXECUTE FUNCTION public.reject_legacy_profile_save();
CREATE TRIGGER require_current_profile_client
  BEFORE INSERT OR UPDATE OR DELETE ON public.user_projects
  FOR EACH ROW EXECUTE FUNCTION public.reject_legacy_profile_save();
COMMIT;
