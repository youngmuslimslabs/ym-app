-- Phase 1. Install the restricted RPC, then deploy the editor before 00031.
-- Codes remain readable through the old path until phase 2 completes.
BEGIN;

CREATE FUNCTION public.admin_conference_sessions(p_conference_id uuid)
RETURNS TABLE (
  id uuid, conference_id uuid, start_at timestamptz, end_at timestamptz,
  title text, description text, speaker text, room text, is_break boolean,
  capacity integer, check_in_code text, created_at timestamptz, updated_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_authenticated() OR NOT public.is_event_admin(public.get_current_user_id()) THEN
    RAISE EXCEPTION 'Event admin access required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT s.id, s.conference_id, s.start_at, s.end_at, s.title, s.description,
           s.speaker, s.room, s.is_break, s.capacity, s.check_in_code, s.created_at, s.updated_at
      FROM public.sessions s
      WHERE s.conference_id = p_conference_id
      ORDER BY s.start_at, s.id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_conference_sessions(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_conference_sessions(uuid) TO authenticated;

COMMIT;
