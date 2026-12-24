-- Undo 00028_role_approval.sql. Run inside one transaction:
--   psql --single-transaction -v ON_ERROR_STOP=1 -f <this file>
-- Verification decisions already recorded on role_assignments are kept; only the
-- approval machinery is removed. Restores the 00027 audit trigger (no note/reason).
BEGIN;

DROP TRIGGER IF EXISTS repend_roles_after_move ON public.memberships;
DROP FUNCTION IF EXISTS public.repend_roles_after_move();
DROP FUNCTION IF EXISTS public.count_role_requests();
DROP FUNCTION IF EXISTS public.list_role_requests(text);
DROP FUNCTION IF EXISTS public.assign_role_by_email(text, uuid, uuid, date, text, boolean);
DROP FUNCTION IF EXISTS public.assign_role(uuid, uuid, uuid, date, text, boolean);
DROP FUNCTION IF EXISTS public.revoke_role(uuid, text);
DROP FUNCTION IF EXISTS public.reject_role(uuid, text, text);
DROP FUNCTION IF EXISTS public.verify_role(uuid, text, uuid, text, uuid);
DROP FUNCTION IF EXISTS public.role_review_version(public.role_assignments, uuid);
DROP FUNCTION IF EXISTS public.can_act_on_role(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.holds_approver_role(uuid, uuid);
DROP FUNCTION IF EXISTS public.scope_label(public.scope_type, uuid);
DROP FUNCTION IF EXISTS public.derive_role_scope(uuid, public.scope_type);
DROP FUNCTION IF EXISTS public.scope_within(public.scope_type, uuid, public.scope_type, uuid);
DROP FUNCTION IF EXISTS public.resolve_scope(public.scope_type, uuid);
DROP TABLE IF EXISTS public.role_type_approvers;

CREATE OR REPLACE FUNCTION public.log_role_assignment_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - 'updated_at') = (to_jsonb(OLD) - 'updated_at') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.role_assignment_audit
      (action, role_assignment_id, target_user_id, actor_user_id, old_row, new_row)
    VALUES ('DELETE', OLD.id, OLD.user_id, public.get_current_user_id(), to_jsonb(OLD), NULL);
    RETURN OLD;
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO public.role_assignment_audit
      (action, role_assignment_id, target_user_id, actor_user_id, old_row, new_row)
    VALUES ('INSERT', NEW.id, NEW.user_id, public.get_current_user_id(), NULL, to_jsonb(NEW));
    RETURN NEW;
  ELSE
    INSERT INTO public.role_assignment_audit
      (action, role_assignment_id, target_user_id, actor_user_id, old_row, new_row)
    VALUES ('UPDATE', NEW.id, NEW.user_id, public.get_current_user_id(), to_jsonb(OLD), to_jsonb(NEW));
    RETURN NEW;
  END IF;
END;
$$;

COMMIT;
