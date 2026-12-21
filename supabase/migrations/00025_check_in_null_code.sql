-- ============================================================================
-- 00025_check_in_null_code.sql
-- ============================================================================
-- Issue #73. Replaces check_in_to_session; no tables or data change.
--
--   1. A NULL code no longer checks the member in. `lower(v_code) <> lower(NULL)`
--      evaluates to NULL, so the IF was skipped and the call succeeded with no
--      code at all.
--   2. Both sides are trimmed before the (already case-insensitive) comparison.
--
-- CREATE OR REPLACE keeps the function's existing grants.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_in_to_session(p_session_id uuid, p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_user_id UUID;
  v_code TEXT;
  v_inserted INTEGER;
BEGIN
  v_user_id := get_current_user_id();
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT check_in_code INTO v_code FROM sessions WHERE id = p_session_id;
  -- Case-insensitive match: codes are shared verbally / on signage, so a code
  -- printed 'AB12' must still validate when typed 'ab12' (mobile keyboards
  -- often don't auto-capitalize this field).
  IF v_code IS NULL
     OR p_code IS NULL
     OR lower(btrim(v_code)) <> lower(btrim(p_code)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid code');
  END IF;

  INSERT INTO session_check_ins (session_id, user_id) VALUES (p_session_id, v_user_id)
  ON CONFLICT (session_id, user_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'alreadyCheckedIn', v_inserted = 0);
END;
$$;
