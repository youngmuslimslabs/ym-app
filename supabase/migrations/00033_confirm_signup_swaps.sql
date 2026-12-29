-- Apply after 00029. Old clients may still book an open slot but cannot
-- replace a signup without explicitly confirming the current conflicts.
BEGIN;
CREATE FUNCTION public.confirm_session_signup(p_session_id uuid, p_confirmed_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  member_id uuid := public.get_current_user_id();
  event_id uuid;
  target public.sessions%ROWTYPE;
  conflicts uuid[];
  confirmed uuid[];
BEGIN
  IF member_id IS NULL OR NOT public.is_authenticated() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT s.conference_id INTO event_id
    FROM public.sessions s JOIN public.conference_attendees a ON a.conference_id=s.conference_id
    WHERE s.id=p_session_id AND a.user_id=member_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not an attendee of this conference');
  END IF;

  -- Serialize different targets for one attendee. Lock session rows in the
  -- same order for all attendees, including two members swapping in reverse.
  PERFORM pg_advisory_xact_lock(hashtextextended(member_id::text || ':' || event_id::text, 0));
  PERFORM s.id FROM public.sessions s
    WHERE s.conference_id=event_id AND (s.id=p_session_id OR EXISTS (
      SELECT 1 FROM public.session_signups r WHERE r.user_id=member_id AND r.session_id=s.id
    )) ORDER BY s.id FOR UPDATE;
  SELECT * INTO target FROM public.sessions WHERE id=p_session_id AND conference_id=event_id;
  IF NOT FOUND OR target.is_break THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session unavailable');
  END IF;

  PERFORM 1 FROM public.conference_attendees a JOIN public.conferences c ON c.id=a.conference_id
    WHERE a.conference_id=event_id AND a.user_id=member_id AND c.status='published'
    FOR SHARE OF a,c;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Conference unavailable');
  END IF;

  -- Wait for current check-ins or cancellations before taking a fresh
  -- statement snapshot. A checked-in signup must survive a swap.
  PERFORM r.id FROM public.session_signups r JOIN public.sessions s ON s.id=r.session_id
    WHERE r.user_id=member_id AND s.conference_id=event_id ORDER BY r.id FOR UPDATE OF r;
  IF EXISTS (SELECT 1 FROM public.session_signups WHERE session_id=p_session_id AND user_id=member_id) THEN
    RETURN jsonb_build_object('success', true, 'replaced_session_ids', ARRAY[]::uuid[]);
  END IF;
  IF now() >= target.end_at + interval '60 minutes' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sign-ups for this session have closed');
  END IF;
  IF target.capacity IS NOT NULL AND target.capacity <=
      (SELECT count(*) FROM public.session_signups WHERE session_id=p_session_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session full');
  END IF;

  SELECT coalesce(array_agg(s.id ORDER BY s.id), ARRAY[]::uuid[]) INTO conflicts
    FROM public.session_signups r JOIN public.sessions s ON s.id=r.session_id
    WHERE r.user_id=member_id AND s.conference_id=event_id
      AND now() < s.end_at + interval '60 minutes'
      AND tstzrange(s.start_at,s.end_at) && tstzrange(target.start_at,target.end_at)
      AND NOT EXISTS (SELECT 1 FROM public.session_check_ins ci
                      WHERE ci.user_id=member_id AND ci.session_id=s.id);
  SELECT ARRAY(SELECT id FROM unnest(p_confirmed_ids) id ORDER BY id) INTO confirmed;
  IF confirmed IS DISTINCT FROM conflicts THEN
    RETURN jsonb_build_object('success', false, 'error', 'Your sign-ups changed. Reload the schedule and try again.',
                              'conflict_ids', conflicts);
  END IF;

  DELETE FROM public.session_signups WHERE user_id=member_id AND session_id=ANY(conflicts);
  INSERT INTO public.session_signups(session_id,user_id) VALUES(p_session_id,member_id);
  RETURN jsonb_build_object('success', true, 'replaced_session_ids', conflicts);
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_session_signup(uuid,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_session_signup(uuid,uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.signup_for_session(p_session_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.confirm_session_signup(p_session_id, ARRAY[]::uuid[]);
$$;
COMMIT;
