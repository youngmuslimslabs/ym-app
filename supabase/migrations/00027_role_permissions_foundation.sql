-- ============================================================================
-- 00027_role_permissions_foundation.sql
-- ============================================================================
-- Step 1 of role-based access: separate "position" (what a member claims to be)
-- from "permission" (what they may do). ADDITIVE ONLY — no existing policy,
-- function or app behaviour changes:
--
--   * role_assignments gains a verification status. A member's own claims are
--     always 'pending'; only an approver (a later migration's SECURITY DEFINER
--     functions) or the server can mark one 'verified'.
--   * permissions + role_type_permissions: which role type confers which
--     permission.
--   * has_permission(user, permission): the single gate later migrations will
--     use in RLS and server code. Today it only answers for what is_event_admin
--     already answers (event_admin -> conference.manage) plus the new Role
--     Admin super-user permission. is_event_admin() is deliberately untouched,
--     so nothing changes for users until a later migration switches policies
--     over.
--   * role_assignment_audit: append-only log of role writes.
--   * A guard that the last verified Role Admin can never be removed.
--
-- Every existing role_assignments row becomes 'pending' (the column default);
-- Event Admin keeps working because is_event_admin() ignores the status.
--
-- NOT here (later steps): approval/assign RPCs, scoped (region/subregion/NN)
-- matching, switching policies/requireAdmin to has_permission.
--
-- Depends on 00001 (role_assignments, role_types, users, get_current_user_id,
-- is_event_admin) and 00026 (is_authenticated() = linked org member).
--
-- Apply only after a live backup, dry-run first inside BEGIN ... ROLLBACK.
-- Rollback: supabase/rollbacks/00027_role_permissions_foundation_rollback.sql
-- After applying: regenerate src/types/database.types.ts.
-- ============================================================================
BEGIN;

-- 1. Verification status on role claims ---------------------------------------
ALTER TABLE public.role_assignments
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

ALTER TABLE public.role_assignments
  DROP CONSTRAINT IF EXISTS role_assignments_verification_status_check;
ALTER TABLE public.role_assignments
  ADD CONSTRAINT role_assignments_verification_status_check
  CHECK (verification_status IN ('pending', 'verified', 'rejected'));

CREATE INDEX IF NOT EXISTS idx_role_assignments_verification_status
  ON public.role_assignments(verification_status);

-- Members can already INSERT/UPDATE their own role_assignments rows, so without
-- this guard a direct API call could mark a self-selected role 'verified', or
-- edit a verified NNC into a Regional Coordinator and keep the verification.
-- anon/authenticated (PostgREST) are constrained; service_role, the table owner
-- and SECURITY DEFINER functions (current_user = owner) are not.
CREATE OR REPLACE FUNCTION public.protect_role_verification()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.verification_status := 'pending';
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
    ELSE
      IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
         OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
         OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
        RAISE EXCEPTION 'Role verification is managed by an approver'
          USING ERRCODE = '42501';
      END IF;
      -- Changing what the role IS invalidates an earlier decision on it.
      IF OLD.verification_status <> 'pending'
         AND (NEW.role_type_id IS DISTINCT FROM OLD.role_type_id
              OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
              OR NEW.role_type_custom IS DISTINCT FROM OLD.role_type_custom
              -- A former holder cannot revive a replaced or time-limited grant.
              OR (NOT OLD.is_active AND NEW.is_active)
              OR (OLD.end_date IS NOT NULL AND
                  (NEW.end_date IS NULL OR NEW.end_date > OLD.end_date))) THEN
        NEW.verification_status := 'pending';
        NEW.verified_by := NULL;
        NEW.verified_at := NULL;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_role_verification ON public.role_assignments;
CREATE TRIGGER protect_role_verification
  BEFORE INSERT OR UPDATE ON public.role_assignments
  FOR EACH ROW EXECUTE FUNCTION public.protect_role_verification();

-- 2. Role Admin (super user) role type ----------------------------------------
-- 'system' category: members can never self-grant, edit or delete it (the
-- role_assignments policies from 00001/00026 already exclude that category).
-- Event Admin is also created by seed.sql, which runs AFTER migrations on a
-- fresh database; upserting it here (identical values) keeps the permission
-- mapping below from silently being empty there.
INSERT INTO public.role_types (name, code, category, scope_type, max_per_scope, description, sort_order)
VALUES
  ('Event Admin', 'event_admin', 'system', 'national', NULL,
   'Can create and manage conferences, sessions, rosters', 100),
  ('Role Admin', 'role_admin', 'system', 'national', NULL,
   'Super user: can assign and verify any role, manage role admins', 101)
ON CONFLICT (code) DO NOTHING;

-- 3. Permission catalog + role-type mapping -----------------------------------
CREATE TABLE IF NOT EXISTS public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  description text,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.role_type_permissions (
  role_type_id uuid NOT NULL REFERENCES public.role_types(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now() NOT NULL,
  PRIMARY KEY (role_type_id, permission_id)
);
CREATE INDEX IF NOT EXISTS idx_role_type_permissions_permission
  ON public.role_type_permissions(permission_id);

ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_type_permissions ENABLE ROW LEVEL SECURITY;

-- Readable by organization members; writable only by migrations/service_role.
DROP POLICY IF EXISTS "Members can view permissions" ON public.permissions;
CREATE POLICY "Members can view permissions" ON public.permissions
  FOR SELECT USING (public.is_authenticated());
DROP POLICY IF EXISTS "Members can view role_type_permissions" ON public.role_type_permissions;
CREATE POLICY "Members can view role_type_permissions" ON public.role_type_permissions
  FOR SELECT USING (public.is_authenticated());
REVOKE ALL ON public.permissions FROM anon;
REVOKE ALL ON public.role_type_permissions FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.permissions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.role_type_permissions FROM authenticated;

-- Seed only what today's code already enforces, plus the super-user permission.
INSERT INTO public.permissions (code, description) VALUES
  ('conference.manage', 'Create and manage conferences, sessions and rosters'),
  ('roles.assign_any', 'Assign and verify any role; manage role admins')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_type_permissions (role_type_id, permission_id)
SELECT rt.id, p.id
  FROM public.role_types rt
  JOIN public.permissions p
    ON (rt.code = 'event_admin' AND p.code = 'conference.manage')
    OR (rt.code = 'role_admin'  AND p.code = 'roles.assign_any')
ON CONFLICT DO NOTHING;

-- 4. has_permission: the single authorization gate ----------------------------
-- True only for a VERIFIED, active, unexpired role whose type confers the
-- permission. Global (not scope-aware) for now; scope matching comes later.
CREATE OR REPLACE FUNCTION public.has_permission(p_user_id uuid, p_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.role_assignments ra
      JOIN public.role_type_permissions rtp ON rtp.role_type_id = ra.role_type_id
      JOIN public.permissions p ON p.id = rtp.permission_id
     WHERE ra.user_id = p_user_id
       AND p.code = p_permission
       AND ra.verification_status = 'verified'
       AND ra.is_active
       AND (ra.end_date IS NULL OR ra.end_date >= CURRENT_DATE)
  );
$$;

-- Convenience for the signed-in caller (the client never passes a user id).
CREATE OR REPLACE FUNCTION public.has_my_permission(p_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.has_permission(public.get_current_user_id(), p_permission);
$$;

REVOKE EXECUTE ON FUNCTION public.has_permission(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_my_permission(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_my_permission(text) TO authenticated, service_role;

-- 5. Append-only audit log of role writes -------------------------------------
CREATE TABLE IF NOT EXISTS public.role_assignment_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  role_assignment_id uuid,          -- no FK: the row may later be deleted
  target_user_id uuid,              -- no FK: history survives user removal
  actor_user_id uuid,               -- NULL for service_role / migrations
  old_row jsonb,
  new_row jsonb,
  note text,
  reason text,
  created_at timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_role_assignment_audit_target
  ON public.role_assignment_audit(target_user_id, created_at DESC);

ALTER TABLE public.role_assignment_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Role admins can view role audit" ON public.role_assignment_audit;
CREATE POLICY "Role admins can view role audit" ON public.role_assignment_audit
  FOR SELECT USING (
    public.has_permission(public.get_current_user_id(), 'roles.assign_any')
    OR public.is_event_admin(public.get_current_user_id())
  );
-- No INSERT/UPDATE/DELETE policy and no write grants: only the SECURITY DEFINER
-- trigger below can add rows, and nothing can alter or remove them.
REVOKE ALL ON public.role_assignment_audit FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.role_assignment_audit FROM authenticated;

CREATE OR REPLACE FUNCTION public.log_role_assignment_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  -- A profile save re-upserts unchanged roles; don't log updates that change
  -- nothing but updated_at.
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
DROP TRIGGER IF EXISTS log_role_assignment_change ON public.role_assignments;
CREATE TRIGGER log_role_assignment_change
  AFTER INSERT OR UPDATE OR DELETE ON public.role_assignments
  FOR EACH ROW EXECUTE FUNCTION public.log_role_assignment_change();

-- 6. The last verified Role Admin can never be removed ------------------------
-- Covers delete, deactivate, expire, un-verify, retype and reassign. Break-glass
-- (e.g. a DBA replacing the only super user): disable this trigger in a
-- transaction, make the change, re-enable it.
CREATE OR REPLACE FUNCTION public.guard_last_role_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_admin_type uuid;
  v_removing boolean;
BEGIN
  SELECT id INTO v_admin_type FROM public.role_types WHERE code = 'role_admin';

  IF OLD.role_type_id IS DISTINCT FROM v_admin_type
     OR OLD.verification_status <> 'verified'
     OR NOT OLD.is_active
     OR (OLD.end_date IS NOT NULL AND OLD.end_date < CURRENT_DATE) THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;   -- OLD was not an active, verified Role Admin
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_removing := true;
  ELSE
    v_removing := NEW.role_type_id IS DISTINCT FROM OLD.role_type_id
      OR NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.verification_status <> 'verified'
      OR NOT NEW.is_active
      OR (NEW.end_date IS NOT NULL AND NEW.end_date < CURRENT_DATE);
  END IF;

  IF v_removing AND NOT EXISTS (
    SELECT 1 FROM public.role_assignments ra
     WHERE ra.id <> OLD.id
       AND ra.role_type_id = v_admin_type
       AND ra.verification_status = 'verified'
       AND ra.is_active
       AND (ra.end_date IS NULL OR ra.end_date >= CURRENT_DATE)
  ) THEN
    RAISE EXCEPTION 'Cannot remove the last Role Admin'
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_last_role_admin ON public.role_assignments;
CREATE TRIGGER guard_last_role_admin
  BEFORE UPDATE OR DELETE ON public.role_assignments
  FOR EACH ROW EXECUTE FUNCTION public.guard_last_role_admin();

COMMIT;
