-- Apply after 00026. Keep the existing RPC signature, grants and stored records.
BEGIN;

CREATE OR REPLACE FUNCTION public.check_in_to_session(p_session_id uuid, p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_user_id uuid := public.get_current_user_id();
  v_code text;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_authenticated() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Members sign up first, including during grace. Organizers can still
  -- record walk-ins directly under the existing admin policy.
  SELECT s.check_in_code INTO v_code
    FROM public.sessions s
    JOIN public.conferences c ON c.id = s.conference_id
    JOIN public.conference_attendees a ON a.conference_id = c.id AND a.user_id = v_user_id
    JOIN public.session_signups r ON r.session_id = s.id AND r.user_id = v_user_id
    WHERE s.id = p_session_id AND c.status = 'published' AND NOT s.is_break
      AND s.start_at <= now() AND now() < s.end_at + interval '60 minutes'
    FOR SHARE OF s, c, a, r;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Check-in is not available for this session');
  END IF;
  IF nullif(btrim(v_code), '') IS NULL OR p_code IS NULL
     OR lower(btrim(v_code)) <> lower(btrim(p_code)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid code');
  END IF;

  INSERT INTO public.session_check_ins(session_id, user_id) VALUES (p_session_id, v_user_id)
    ON CONFLICT (session_id, user_id) DO NOTHING;
  RETURN jsonb_build_object('success', true, 'alreadyCheckedIn', NOT FOUND);
END;
$$;

-- Both branches of the feedback upsert must check the destination.
-- A recorded walk-in counts as attendance even without a signup.
ALTER POLICY "Insert feedback after session ends" ON public.session_feedback
  WITH CHECK (
    user_id = public.get_current_user_id() AND public.is_authenticated()
    AND EXISTS (
      SELECT 1 FROM public.sessions s
      JOIN public.conferences c ON c.id = s.conference_id
      JOIN public.conference_attendees a ON a.conference_id = c.id
      JOIN public.session_check_ins ci ON ci.session_id = s.id AND ci.user_id = a.user_id
      WHERE s.id = session_feedback.session_id AND a.user_id = session_feedback.user_id
        AND c.status = 'published' AND NOT s.is_break AND s.end_at <= now()
    )
  );

ALTER POLICY "Update own feedback" ON public.session_feedback
  WITH CHECK (
    user_id = public.get_current_user_id() AND public.is_authenticated()
    AND EXISTS (
      SELECT 1 FROM public.sessions s
      JOIN public.conferences c ON c.id = s.conference_id
      JOIN public.conference_attendees a ON a.conference_id = c.id
      JOIN public.session_check_ins ci ON ci.session_id = s.id AND ci.user_id = a.user_id
      WHERE s.id = session_feedback.session_id AND a.user_id = session_feedback.user_id
        AND c.status = 'published' AND NOT s.is_break AND s.end_at <= now()
    )
  );

-- Wait for in-flight check-ins before reading attendance history. Each
-- following statement gets a fresh snapshot under READ COMMITTED.
CREATE OR REPLACE FUNCTION public.remove_attendee(p_conference_id uuid, p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_event_admin(public.get_current_user_id()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;

  PERFORM 1 FROM public.conference_attendees
    WHERE conference_id = p_conference_id AND user_id = p_user_id FOR UPDATE;

  DELETE FROM public.session_feedback f USING public.sessions s
    WHERE f.session_id = s.id AND s.conference_id = p_conference_id AND f.user_id = p_user_id;
  DELETE FROM public.session_check_ins ci USING public.sessions s
    WHERE ci.session_id = s.id AND s.conference_id = p_conference_id AND ci.user_id = p_user_id;
  DELETE FROM public.session_signups r USING public.sessions s
    WHERE r.session_id = s.id AND s.conference_id = p_conference_id AND r.user_id = p_user_id;
  DELETE FROM public.conference_attendees
    WHERE conference_id = p_conference_id AND user_id = p_user_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_signup(p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_user_id uuid := public.get_current_user_id();
  v_end_at timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  SELECT end_at INTO v_end_at FROM public.sessions WHERE id = p_session_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session not found');
  END IF;
  IF now() >= v_end_at + interval '60 minutes' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot cancel after the check-in window has closed');
  END IF;

  PERFORM 1 FROM public.session_signups
    WHERE session_id = p_session_id AND user_id = v_user_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.session_check_ins
             WHERE session_id = p_session_id AND user_id = v_user_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot cancel after checking in');
  END IF;
  DELETE FROM public.session_signups WHERE session_id = p_session_id AND user_id = v_user_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

COMMIT;
