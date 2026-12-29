-- Phase 2. Apply after the editor uses admin_conference_sessions.
-- Grant each new schedule column by name. Never restore table-wide SELECT.
BEGIN;
-- Row policies still decide which sessions are visible. Explicit column
-- grants prevent both full-row reads and predicates on the secret column.
REVOKE SELECT ON public.sessions FROM PUBLIC, anon, authenticated;
REVOKE SELECT (check_in_code) ON public.sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, conference_id, start_at, end_at, title, description, speaker,
              room, is_break, capacity, created_at, updated_at)
  ON public.sessions TO authenticated;
COMMIT;
