-- ============================================================================
-- 00028_role_approval.sql
-- ============================================================================
-- Who may verify which role, and the RPCs the admin portal / approver inbox
-- call. Builds on 00027 (verification columns, has_permission, audit).
--
-- Model
--   * Super users (verified Role Admin => roles.assign_any) may verify, assign,
--     reject or revoke ANY role, except their own (the other super user does it).
--   * Everyone else is approved DOWN the YM hierarchy via role_type_approvers:
--     an approver must hold a VERIFIED, active, unexpired approver role whose
--     scope CONTAINS the target scope (a NeighborNet Coordinator approves Core
--     Team members of their own NeighborNet only, and so on).
--   * Role types with no approver row (National Shura, Regional Coordinator,
--     Cabinet Dept Head, Regional Cloud Rep, every 'system' role) are verified
--     by super users only.
--   * Nobody acts on their own role row.
--   * Geographic scope is derived from the claimant's membership unless the
--     approver supplies one; Cabinet scope is always chosen by the approver.
--
-- All RPCs return jsonb { success, error?, ... } and re-check authority on the
-- server every call (no cached permission is trusted).
-- ============================================================================
BEGIN;

-- 1. Approver map (by code, so it does not depend on seed.sql having run) ------
CREATE TABLE IF NOT EXISTS public.role_type_approvers (
  role_type_code          text NOT NULL,
  approver_role_type_code text NOT NULL,
  PRIMARY KEY (role_type_code, approver_role_type_code),
  CHECK (role_type_code <> approver_role_type_code)
);
ALTER TABLE public.role_type_approvers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members can view role approvers" ON public.role_type_approvers;
CREATE POLICY "Members can view role approvers" ON public.role_type_approvers
  FOR SELECT USING (public.is_authenticated());
REVOKE ALL ON public.role_type_approvers FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.role_type_approvers FROM authenticated;

INSERT INTO public.role_type_approvers (role_type_code, approver_role_type_code) VALUES
  ('src',              'rc'),
  ('sr_sg',            'rc'),
  ('reg_special_proj', 'rc'),
  ('nnc',              'src'),
  ('ct_member',        'nnc'),
  ('team_lead',        'dept_head'),
  ('team_member',      'team_lead'),
  ('team_member',      'dept_head'),
  ('cloud_coord',      'reg_cloud_rep'),
  ('cloud_member',     'cloud_coord')
ON CONFLICT DO NOTHING;

-- 2. Scope helpers ---------------------------------------------------------------
-- The ancestors of a scope row (NULL columns = not applicable / not found).
CREATE OR REPLACE FUNCTION public.resolve_scope(p_type public.scope_type, p_id uuid)
RETURNS TABLE (region_id uuid, subregion_id uuid, neighbor_net_id uuid, department_id uuid, team_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT r.id, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid
    FROM regions r WHERE p_type = 'region' AND r.id = p_id
  UNION ALL
  SELECT s.region_id, s.id, NULL::uuid, NULL::uuid, NULL::uuid
    FROM subregions s WHERE p_type = 'subregion' AND s.id = p_id
  UNION ALL
  SELECT s.region_id, s.id, n.id, NULL::uuid, NULL::uuid
    FROM neighbor_nets n JOIN subregions s ON s.id = n.subregion_id
   WHERE p_type = 'neighbor_net' AND n.id = p_id
  UNION ALL
  SELECT NULL::uuid, NULL::uuid, NULL::uuid, d.id, NULL::uuid
    FROM cabinet_departments d WHERE p_type = 'cabinet_department' AND d.id = p_id
  UNION ALL
  SELECT NULL::uuid, NULL::uuid, NULL::uuid, t.department_id, t.id
    FROM cabinet_teams t WHERE p_type = 'cabinet_team' AND t.id = p_id;
$$;

-- Is the child scope the same as, or inside, the parent scope? 'national'
-- contains everything; geography and cabinet never contain each other.
CREATE OR REPLACE FUNCTION public.scope_within(
  p_child_type public.scope_type, p_child_id uuid,
  p_parent_type public.scope_type, p_parent_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN p_parent_type = 'national' THEN true
    WHEN p_child_type = 'national' OR p_child_id IS NULL OR p_parent_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1 FROM public.resolve_scope(p_child_type, p_child_id) c
       WHERE CASE p_parent_type
               WHEN 'region'             THEN c.region_id        = p_parent_id
               WHEN 'subregion'          THEN c.subregion_id     = p_parent_id
               WHEN 'neighbor_net'       THEN c.neighbor_net_id  = p_parent_id
               WHEN 'cabinet_department' THEN c.department_id    = p_parent_id
               WHEN 'cabinet_team'       THEN c.team_id          = p_parent_id
             END)
  END;
$$;

-- Geographic scope of a claimant, from their current membership. NULL when it
-- cannot be derived (no membership, or a Cabinet scope).
CREATE OR REPLACE FUNCTION public.derive_role_scope(p_user_id uuid, p_scope_type public.scope_type)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE p_scope_type
           WHEN 'neighbor_net' THEN m.neighbor_net_id
           WHEN 'subregion'    THEN COALESCE(m.subregion_id, n.subregion_id)
           WHEN 'region'       THEN COALESCE(m.region_id, s.region_id, ns.region_id)
         END
    FROM memberships m
    LEFT JOIN neighbor_nets n  ON n.id  = m.neighbor_net_id
    LEFT JOIN subregions   s   ON s.id  = m.subregion_id
    LEFT JOIN subregions   ns  ON ns.id = n.subregion_id
   WHERE m.user_id = p_user_id AND m.status = 'active' AND m.left_at IS NULL
   ORDER BY m.created_at DESC
   LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.scope_label(p_type public.scope_type, p_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE p_type
    WHEN 'national' THEN 'National'
    WHEN 'region' THEN (SELECT name FROM regions WHERE id = p_id)
    WHEN 'subregion' THEN (SELECT name FROM subregions WHERE id = p_id)
    WHEN 'neighbor_net' THEN (SELECT name FROM neighbor_nets WHERE id = p_id)
    WHEN 'cabinet_department' THEN (SELECT name FROM cabinet_departments WHERE id = p_id)
    WHEN 'cabinet_team' THEN (SELECT d.name || ' / ' || t.name FROM cabinet_teams t
                                JOIN cabinet_departments d ON d.id = t.department_id WHERE t.id = p_id)
  END;
$$;

-- 3. Authority ----------------------------------------------------------------
-- May p_actor verify/assign/reject/revoke a role of this type at this scope?
-- (Self-action is blocked by the callers, which know the target user.)
CREATE OR REPLACE FUNCTION public.can_act_on_role(p_actor uuid, p_role_type_id uuid, p_scope_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p_actor IS NOT NULL AND (
    public.has_permission(p_actor, 'roles.assign_any')
    OR EXISTS (
      SELECT 1
        FROM role_types target
        JOIN role_type_approvers rta ON rta.role_type_code = target.code
        JOIN role_types appr ON appr.code = rta.approver_role_type_code
        JOIN role_assignments a ON a.role_type_id = appr.id
       WHERE target.id = p_role_type_id
         AND target.scope_type <> 'national'
         AND a.user_id = p_actor
         AND a.verification_status = 'verified'
         AND a.is_active
         AND (a.end_date IS NULL OR a.end_date >= CURRENT_DATE)
         AND public.scope_within(target.scope_type, p_scope_id, appr.scope_type, a.scope_id)
    )
  );
$$;

-- Does p_actor hold a verified, current approver role for this role type, at ANY
-- scope? Used only to decide who SEES a claim whose scope is not known yet (a
-- Team Lead claim has no team): approving still requires the chosen scope to fall
-- inside the approver's own scope (can_act_on_role).
CREATE OR REPLACE FUNCTION public.holds_approver_role(p_actor uuid, p_role_type_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p_actor IS NOT NULL AND EXISTS (
    SELECT 1
      FROM role_types target
      JOIN role_type_approvers rta ON rta.role_type_code = target.code
      JOIN role_types appr ON appr.code = rta.approver_role_type_code
      JOIN role_assignments a ON a.role_type_id = appr.id
     WHERE target.id = p_role_type_id
       AND a.user_id = p_actor
       AND a.verification_status = 'verified'
       AND a.is_active
       AND (a.end_date IS NULL OR a.end_date >= CURRENT_DATE));
$$;

-- 4. Audit: let RPCs attach a note and reason to the row the trigger writes ----
CREATE OR REPLACE FUNCTION public.log_role_assignment_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_note   text := NULLIF(current_setting('app.role_audit_note', true), '');
  v_reason text := NULLIF(current_setting('app.role_audit_reason', true), '');
BEGIN
  -- A profile save re-upserts unchanged roles; don't log updates that change
  -- nothing but updated_at.
  IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - 'updated_at') = (to_jsonb(OLD) - 'updated_at') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.role_assignment_audit
      (action, role_assignment_id, target_user_id, actor_user_id, old_row, new_row, note, reason)
    VALUES ('DELETE', OLD.id, OLD.user_id, public.get_current_user_id(), to_jsonb(OLD), NULL, v_note, v_reason);
    RETURN OLD;
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO public.role_assignment_audit
      (action, role_assignment_id, target_user_id, actor_user_id, old_row, new_row, note, reason)
    VALUES ('INSERT', NEW.id, NEW.user_id, public.get_current_user_id(), NULL, to_jsonb(NEW), v_note, v_reason);
    RETURN NEW;
  ELSE
    INSERT INTO public.role_assignment_audit
      (action, role_assignment_id, target_user_id, actor_user_id, old_row, new_row, note, reason)
    VALUES ('UPDATE', NEW.id, NEW.user_id, public.get_current_user_id(), to_jsonb(OLD), to_jsonb(NEW), v_note, v_reason);
    RETURN NEW;
  END IF;
END;
$$;

-- Compare the original claim, including the place shown in the inbox. A
-- membership move can change that place without touching the assignment.
CREATE OR REPLACE FUNCTION public.role_review_version(ra public.role_assignments, effective_scope uuid)
RETURNS text LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT jsonb_build_array(ra.id, ra.user_id, ra.role_type_id, ra.role_type_custom,
                           effective_scope, extract(epoch FROM ra.updated_at))::text;
$$;
REVOKE ALL ON FUNCTION public.role_review_version(public.role_assignments, uuid) FROM PUBLIC, anon, authenticated;

-- 5. RPCs -----------------------------------------------------------------------
-- verify_role: approve a claim. p_scope_id / p_new_role_type_id let the approver
-- fill in a missing scope or approve "with changes" (the original claim stays in
-- the audit row's old_row).
CREATE OR REPLACE FUNCTION public.verify_role(
  p_assignment_id uuid,
  p_expected_version text,
  p_scope_id uuid DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_new_role_type_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_actor   uuid := public.get_current_user_id();
  ra        public.role_assignments%ROWTYPE;
  v_type    public.role_types%ROWTYPE;
  v_scope   uuid;
  v_changed boolean;
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT * INTO ra FROM public.role_assignments WHERE id = p_assignment_id FOR UPDATE;
  IF NOT FOUND OR ra.verification_status <> 'pending' OR NOT ra.is_active OR ra.end_date < CURRENT_DATE THEN
    RETURN jsonb_build_object('success', false, 'code', 'stale_request', 'error', 'Request changed or already decided. Review the updated inbox.');
  END IF;
  IF ra.user_id = v_actor THEN
    RETURN jsonb_build_object('success', false, 'error', 'You cannot approve your own role');
  END IF;
  SELECT * INTO v_type FROM public.role_types WHERE id = ra.role_type_id;
  IF FOUND THEN
    v_scope := CASE WHEN v_type.scope_type = 'national' THEN NULL
                    ELSE COALESCE(ra.scope_id, public.derive_role_scope(ra.user_id, v_type.scope_type)) END;
  END IF;
  IF p_expected_version IS DISTINCT FROM public.role_review_version(ra, v_scope) THEN
    RETURN jsonb_build_object('success', false, 'code', 'stale_request', 'error', 'Request changed. Review the updated inbox.');
  END IF;

  SELECT * INTO v_type FROM public.role_types WHERE id = COALESCE(p_new_role_type_id, ra.role_type_id);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error',
      CASE WHEN p_new_role_type_id IS NOT NULL THEN 'Unknown role type'
           ELSE 'Choose a role type for this custom role' END);
  END IF;
  v_changed := v_type.id IS DISTINCT FROM ra.role_type_id;

  IF v_type.scope_type = 'national' THEN
    v_scope := NULL;
  ELSE
    v_scope := COALESCE(p_scope_id, CASE WHEN v_changed
      THEN public.derive_role_scope(ra.user_id, v_type.scope_type) ELSE v_scope END);
    IF v_scope IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Choose a scope for this role', 'code', 'needs_scope');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.resolve_scope(v_type.scope_type, v_scope)) THEN
      RETURN jsonb_build_object('success', false, 'error', 'That scope does not exist');
    END IF;
  END IF;

  IF NOT public.can_act_on_role(v_actor, v_type.id, v_scope) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You are not authorized to verify this role here');
  END IF;

  IF v_type.max_per_scope IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_type.id::text || ':' || COALESCE(v_scope::text, 'national'), 0));
    IF (SELECT count(*) FROM public.role_assignments o
         WHERE o.role_type_id = v_type.id AND o.id <> ra.id
           AND o.verification_status = 'verified' AND o.is_active
           AND (o.end_date IS NULL OR o.end_date >= CURRENT_DATE)
           AND o.scope_id IS NOT DISTINCT FROM v_scope) >= v_type.max_per_scope THEN
      RETURN jsonb_build_object('success', false, 'error',
        'That role is already filled for this scope', 'code', 'slot_full');
    END IF;
  END IF;

  PERFORM set_config('app.role_audit_note', COALESCE(p_note, ''), true);
  PERFORM set_config('app.role_audit_reason', CASE WHEN v_changed THEN 'approved_with_changes' ELSE 'approved' END, true);
  UPDATE public.role_assignments
     SET role_type_id = v_type.id,
         role_type_custom = CASE WHEN v_changed THEN NULL ELSE role_type_custom END,
         scope_id = v_scope,
         verification_status = 'verified',
         verified_by = v_actor,
         verified_at = now()
   WHERE id = ra.id;
  PERFORM set_config('app.role_audit_note', '', true);
  PERFORM set_config('app.role_audit_reason', '', true);

  RETURN jsonb_build_object('success', true, 'id', ra.id);
END;
$$;

-- reject_role: decline a pending claim. A note is required; the member sees it
-- was not approved and can re-request. Nothing is deleted.
CREATE OR REPLACE FUNCTION public.reject_role(p_assignment_id uuid, p_expected_version text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_actor uuid := public.get_current_user_id();
  ra      public.role_assignments%ROWTYPE;
  v_type  public.role_types%ROWTYPE;
  v_scope uuid;
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  IF p_note IS NULL OR btrim(p_note) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Add a short reason so the member knows why');
  END IF;

  SELECT * INTO ra FROM public.role_assignments WHERE id = p_assignment_id FOR UPDATE;
  IF NOT FOUND OR ra.verification_status <> 'pending' OR NOT ra.is_active OR ra.end_date < CURRENT_DATE THEN
    RETURN jsonb_build_object('success', false, 'code', 'stale_request', 'error', 'Request changed or already decided. Review the updated inbox.');
  END IF;
  IF ra.user_id = v_actor THEN
    RETURN jsonb_build_object('success', false, 'error', 'You cannot decide your own role');
  END IF;
  SELECT * INTO v_type FROM public.role_types WHERE id = ra.role_type_id;
  IF FOUND THEN
    v_scope := CASE WHEN v_type.scope_type = 'national' THEN NULL
                    ELSE COALESCE(ra.scope_id, public.derive_role_scope(ra.user_id, v_type.scope_type)) END;
  END IF;
  IF p_expected_version IS DISTINCT FROM public.role_review_version(ra, v_scope) THEN
    RETURN jsonb_build_object('success', false, 'code', 'stale_request', 'error', 'Request changed. Review the updated inbox.');
  END IF;
  -- Custom (typed-in) roles have no type to route by: super users only.
  IF NOT public.can_act_on_role(v_actor, ra.role_type_id, v_scope) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You are not authorized to decide this role');
  END IF;

  PERFORM set_config('app.role_audit_note', btrim(p_note), true);
  PERFORM set_config('app.role_audit_reason', 'rejected', true);
  UPDATE public.role_assignments
     SET verification_status = 'rejected', verified_by = v_actor, verified_at = now()
   WHERE id = ra.id;
  PERFORM set_config('app.role_audit_note', '', true);
  PERFORM set_config('app.role_audit_reason', '', true);

  RETURN jsonb_build_object('success', true, 'id', ra.id);
END;
$$;

-- revoke_role: take verification away from a verified role (leaves, was wrong).
CREATE OR REPLACE FUNCTION public.revoke_role(p_assignment_id uuid, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_actor uuid := public.get_current_user_id();
  ra      public.role_assignments%ROWTYPE;
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  IF p_note IS NULL OR btrim(p_note) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Add a short reason');
  END IF;
  SELECT * INTO ra FROM public.role_assignments WHERE id = p_assignment_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Role not found');
  END IF;
  IF ra.user_id = v_actor THEN
    RETURN jsonb_build_object('success', false, 'error', 'You cannot revoke your own role');
  END IF;
  IF ra.verification_status <> 'verified' THEN
    RETURN jsonb_build_object('success', true, 'already', true);
  END IF;
  IF NOT public.can_act_on_role(v_actor, ra.role_type_id, ra.scope_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You are not authorized to revoke this role');
  END IF;

  PERFORM set_config('app.role_audit_note', btrim(p_note), true);
  PERFORM set_config('app.role_audit_reason', 'revoked', true);
  BEGIN
    UPDATE public.role_assignments
       SET verification_status = 'rejected', verified_by = v_actor, verified_at = now(),
           -- Legacy conference checks rely on active dates, not verification.
           is_active = CASE WHEN ra.role_type_id = (SELECT id FROM public.role_types WHERE code = 'event_admin')
                            THEN false ELSE ra.is_active END
     WHERE id = ra.id;
  EXCEPTION WHEN check_violation THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);   -- last Role Admin guard
  END;
  PERFORM set_config('app.role_audit_note', '', true);
  PERFORM set_config('app.role_audit_reason', '', true);

  RETURN jsonb_build_object('success', true, 'id', ra.id);
END;
$$;

-- assign_role: grant a verified role directly (admin portal / bulk import).
-- If the user already has a pending/rejected row of this type+scope it is
-- verified instead of duplicated. p_replace_holder ends current holders of a
-- full slot (one NNC per NeighborNet, etc.).
CREATE OR REPLACE FUNCTION public.assign_role(
  p_user_id uuid,
  p_role_type_id uuid,
  p_scope_id uuid DEFAULT NULL,
  p_start_date date DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_replace_holder boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_actor    uuid := public.get_current_user_id();
  v_type     public.role_types%ROWTYPE;
  v_scope    uuid;
  v_existing public.role_assignments%ROWTYPE;
  v_holders  jsonb;
  v_id       uuid;
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  IF p_user_id = v_actor THEN
    RETURN jsonb_build_object('success', false, 'error', 'You cannot assign a role to yourself');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Person not found');
  END IF;
  SELECT * INTO v_type FROM public.role_types WHERE id = p_role_type_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unknown role type');
  END IF;

  IF v_type.scope_type = 'national' THEN
    v_scope := NULL;
  ELSE
    v_scope := COALESCE(p_scope_id, public.derive_role_scope(p_user_id, v_type.scope_type));
    IF v_scope IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Choose a scope for this role', 'code', 'needs_scope');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.resolve_scope(v_type.scope_type, v_scope)) THEN
      RETURN jsonb_build_object('success', false, 'error', 'That scope does not exist');
    END IF;
  END IF;
  IF NOT public.can_act_on_role(v_actor, v_type.id, v_scope) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You are not authorized to assign this role here');
  END IF;

  -- Already has it? verify the existing row rather than adding a duplicate.
  SELECT * INTO v_existing FROM public.role_assignments
   WHERE user_id = p_user_id AND role_type_id = v_type.id
     AND scope_id IS NOT DISTINCT FROM v_scope
     AND (end_date IS NULL OR end_date >= CURRENT_DATE)
     -- Reuse a revoked same-day Event Admin row to respect the unique term key.
     AND (is_active OR (v_type.code = 'event_admin' AND verification_status = 'rejected'
                        AND start_date = COALESCE(p_start_date, CURRENT_DATE)))
   ORDER BY (verification_status = 'verified') DESC, created_at DESC LIMIT 1;
  IF FOUND AND v_existing.verification_status = 'verified' THEN
    RETURN jsonb_build_object('success', true, 'already', true, 'id', v_existing.id);
  END IF;

  IF v_type.max_per_scope IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_type.id::text || ':' || COALESCE(v_scope::text, 'national'), 0));
    SELECT COALESCE(jsonb_agg(jsonb_build_object('assignment_id', o.id, 'user_id', o.user_id,
             'name', btrim(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')))), '[]'::jsonb)
      INTO v_holders
      FROM public.role_assignments o JOIN public.users u ON u.id = o.user_id
     WHERE o.role_type_id = v_type.id AND o.verification_status = 'verified' AND o.is_active
       AND (o.end_date IS NULL OR o.end_date >= CURRENT_DATE)
       AND o.scope_id IS NOT DISTINCT FROM v_scope
       AND o.user_id <> p_user_id;
    IF jsonb_array_length(v_holders) >= v_type.max_per_scope THEN
      IF NOT p_replace_holder THEN
        RETURN jsonb_build_object('success', false, 'error', 'That role is already filled for this scope',
                                  'code', 'slot_full', 'holders', v_holders);
      END IF;
      PERFORM set_config('app.role_audit_note', COALESCE(p_note, ''), true);
      PERFORM set_config('app.role_audit_reason', 'replaced', true);
      UPDATE public.role_assignments o
         SET is_active = false, end_date = CURRENT_DATE
       WHERE o.id IN (SELECT (h->>'assignment_id')::uuid FROM jsonb_array_elements(v_holders) h);
    END IF;
  END IF;

  PERFORM set_config('app.role_audit_note', COALESCE(p_note, ''), true);
  PERFORM set_config('app.role_audit_reason', 'assigned', true);
  IF v_existing.id IS NOT NULL THEN
    UPDATE public.role_assignments
       SET verification_status = 'verified', verified_by = v_actor, verified_at = now(),
           is_active = true, scope_id = v_scope, start_date = COALESCE(start_date, p_start_date)
     WHERE id = v_existing.id;
    v_id := v_existing.id;
  ELSE
    INSERT INTO public.role_assignments
      (user_id, role_type_id, scope_id, start_date, verification_status, verified_by, verified_at)
    VALUES (p_user_id, v_type.id, v_scope, COALESCE(p_start_date, CURRENT_DATE), 'verified', v_actor, now())
    RETURNING id INTO v_id;
  END IF;
  PERFORM set_config('app.role_audit_note', '', true);
  PERFORM set_config('app.role_audit_reason', '', true);

  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

-- list_role_requests: claims the caller may decide (everything for super users).
-- needs_scope = non-national claim whose scope cannot be derived yet.
CREATE OR REPLACE FUNCTION public.list_role_requests(p_status text DEFAULT 'pending')
RETURNS TABLE (
  assignment_id uuid, user_id uuid, first_name text, last_name text, email text,
  role_type_id uuid, role_type_name text, role_type_code text, role_type_custom text,
  scope_type public.scope_type, scope_id uuid, scope_label text, needs_scope boolean,
  status text, requested_at timestamptz, request_version text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_actor uuid := public.get_current_user_id();
BEGIN
  IF v_actor IS NULL THEN RETURN; END IF;
  RETURN QUERY
  SELECT x.assignment_id, x.user_id, x.first_name, x.last_name, x.email,
         x.role_type_id, x.role_type_name, x.role_type_code, x.role_type_custom,
         x.scope_type, x.eff_scope,
         CASE WHEN x.eff_scope IS NULL THEN NULL ELSE public.scope_label(x.scope_type, x.eff_scope) END,
         (x.scope_type IS NOT NULL AND x.scope_type <> 'national' AND x.eff_scope IS NULL),
         x.status, x.requested_at, public.role_review_version(x.assignment, x.eff_scope)
    FROM (
      SELECT ra AS assignment, ra.id AS assignment_id, ra.user_id, u.first_name, u.last_name, u.email,
             rt.id AS role_type_id, rt.name AS role_type_name, rt.code AS role_type_code,
             ra.role_type_custom, rt.scope_type,
             CASE WHEN rt.id IS NULL OR rt.scope_type = 'national' THEN NULL
                  ELSE COALESCE(ra.scope_id, public.derive_role_scope(ra.user_id, rt.scope_type)) END AS eff_scope,
             ra.verification_status AS status, ra.created_at AS requested_at
        FROM public.role_assignments ra
        JOIN public.users u ON u.id = ra.user_id
        LEFT JOIN public.role_types rt ON rt.id = ra.role_type_id
       WHERE ra.user_id <> v_actor
         AND ra.is_active AND (ra.end_date IS NULL OR ra.end_date >= CURRENT_DATE)
         AND (p_status = 'all' OR ra.verification_status = p_status)
    ) x
   WHERE public.can_act_on_role(v_actor, x.role_type_id, x.eff_scope)
      -- Cabinet claims carry no scope until an approver picks the team: show them
      -- to anyone who could approve that role type somewhere. Geographic claims
      -- with no membership are NOT shown this way; they escalate to super users.
      OR (x.eff_scope IS NULL
          AND x.scope_type IN ('cabinet_department', 'cabinet_team')
          AND public.holds_approver_role(v_actor, x.role_type_id))
   ORDER BY x.requested_at
   LIMIT 500;
END;
$$;

CREATE OR REPLACE FUNCTION public.count_role_requests()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT count(*)::int FROM public.list_role_requests('pending');
$$;

-- 6. A member who moves must be re-approved for location-scoped roles -----------
CREATE OR REPLACE FUNCTION public.repend_roles_after_move()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_type public.scope_type;
  v_id   uuid;
BEGIN
  IF NEW.status <> 'active' OR NEW.left_at IS NOT NULL THEN RETURN NEW; END IF;
  IF NEW.neighbor_net_id IS NOT NULL THEN v_type := 'neighbor_net'; v_id := NEW.neighbor_net_id;
  ELSIF NEW.subregion_id IS NOT NULL THEN v_type := 'subregion';    v_id := NEW.subregion_id;
  ELSIF NEW.region_id IS NOT NULL THEN    v_type := 'region';       v_id := NEW.region_id;
  ELSE RETURN NEW;                                   -- unplaced: nothing to compare
  END IF;

  PERFORM set_config('app.role_audit_reason', 'membership_changed', true);
  UPDATE public.role_assignments ra
     SET verification_status = 'pending', verified_by = NULL, verified_at = NULL
    FROM public.role_types rt
   WHERE ra.user_id = NEW.user_id
     AND rt.id = ra.role_type_id
     AND ra.verification_status = 'verified'
     AND rt.scope_type IN ('region', 'subregion', 'neighbor_net')
     AND ra.scope_id IS NOT NULL
     -- A conflict is a membership that is neither inside the role's scope nor
     -- a broader place that contains it (a subregion-only member can still be
     -- a verified NeighborNet Coordinator there).
     AND NOT public.scope_within(v_type, v_id, rt.scope_type, ra.scope_id)
     AND NOT public.scope_within(rt.scope_type, ra.scope_id, v_type, v_id);
  PERFORM set_config('app.role_audit_reason', '', true);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS repend_roles_after_move ON public.memberships;
CREATE TRIGGER repend_roles_after_move
  AFTER INSERT OR UPDATE OF neighbor_net_id, subregion_id, region_id, status, left_at
  ON public.memberships
  FOR EACH ROW EXECUTE FUNCTION public.repend_roles_after_move();

-- assign_role_by_email: a super user gives a role to someone by typing their address,
-- even if that person has never signed in. If they have no profile row yet, an empty
-- one is created with just the email; first sign-in links it (link_auth_to_user /
-- claim-user match on email) and fills in the name. A failed assignment (slot full,
-- bad scope) leaves no profile row behind. Super users only: it can create people.
CREATE OR REPLACE FUNCTION public.assign_role_by_email(
  p_email text,
  p_role_type_id uuid,
  p_scope_id uuid DEFAULT NULL,
  p_start_date date DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_replace_holder boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_actor   uuid := public.get_current_user_id();
  v_email   text := lower(btrim(COALESCE(p_email, '')));
  v_user    uuid;
  v_created boolean := false;
  v_claimed boolean;
  v_result  jsonb;
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  IF NOT public.has_permission(v_actor, 'roles.assign_any') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only super users can assign a role by email');
  END IF;
  IF v_email !~ '^[a-z0-9._%+-]+@youngmuslims\.com$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Enter a valid @youngmuslims.com email', 'code', 'bad_email');
  END IF;

  SELECT id, auth_id IS NOT NULL INTO v_user, v_claimed FROM public.users WHERE lower(email) = v_email;
  IF v_user IS NULL THEN
    INSERT INTO public.users (email) VALUES (v_email) RETURNING id INTO v_user;
    v_created := true;
    v_claimed := false;
  END IF;

  v_result := public.assign_role(v_user, p_role_type_id, p_scope_id, p_start_date, p_note, p_replace_holder);

  IF COALESCE((v_result ->> 'success')::boolean, false) IS NOT TRUE THEN
    -- Nothing was assigned: do not leave an empty profile behind.
    IF v_created THEN DELETE FROM public.users WHERE id = v_user; END IF;
    RETURN v_result;
  END IF;
  RETURN v_result || jsonb_build_object('user_id', v_user, 'signed_in', v_claimed, 'created_profile', v_created);
END;
$$;

-- 7. Privileges: helpers internal; RPCs for signed-in members only ----------------
REVOKE ALL ON FUNCTION public.resolve_scope(public.scope_type, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scope_within(public.scope_type, uuid, public.scope_type, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.derive_role_scope(uuid, public.scope_type) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scope_label(public.scope_type, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_act_on_role(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.holds_approver_role(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.repend_roles_after_move() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.verify_role(uuid, text, uuid, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_role(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_role(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.assign_role(uuid, uuid, uuid, date, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.assign_role_by_email(text, uuid, uuid, date, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_role_requests(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.count_role_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_role(uuid, text, uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_role(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_role(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.assign_role(uuid, uuid, uuid, date, text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.assign_role_by_email(text, uuid, uuid, date, text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_role_requests(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.count_role_requests() TO authenticated, service_role;

COMMIT;
