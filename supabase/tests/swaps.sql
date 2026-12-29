-- Synthetic fixtures. The separate concurrency test uses this same schema.
BEGIN;
CREATE FUNCTION pg_temp.assert(ok boolean, reason text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION '%', reason; END IF; END $$;
INSERT INTO auth.users(id,email) VALUES
 ('10000000-0000-4000-8000-000000000001','swaps@youngmuslims.com'),
 ('10000000-0000-4000-8000-000000000002','other@youngmuslims.com');
INSERT INTO conferences(id,name,start_date,end_date,status,published_at)
 VALUES('20000000-0000-4000-8000-000000000001','Swaps',current_date,current_date,'published',now());
INSERT INTO conference_attendees(conference_id,user_id)
 SELECT c.id,u.id FROM conferences c CROSS JOIN users u WHERE u.email='swaps@youngmuslims.com';
INSERT INTO sessions(id,conference_id,title,start_at,end_at,capacity)
 SELECT ('30000000-0000-4000-8000-00000000000'||n)::uuid,'20000000-0000-4000-8000-000000000001',
   'Session '||n,now()+starts,now()+ends,1
 FROM (VALUES(1,interval '0',interval '1 h'),(2,interval '1 h',interval '2 h'),
             (3,interval '0',interval '2 h'),(4,interval '0',interval '2 h')) t(n,starts,ends);
INSERT INTO session_signups(session_id,user_id)
 SELECT '30000000-0000-4000-8000-000000000004',id FROM users WHERE email='other@youngmuslims.com';
SELECT pg_temp.assert(NOT has_function_privilege('anon','public.confirm_session_signup(uuid,uuid[])','EXECUTE'),'anonymous signup');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
DO $$ DECLARE
  a uuid := '30000000-0000-4000-8000-000000000001';
  b uuid := '30000000-0000-4000-8000-000000000002';
  c uuid := '30000000-0000-4000-8000-000000000003';
  full_id uuid := '30000000-0000-4000-8000-000000000004';
BEGIN
  PERFORM pg_temp.assert((signup_for_session(a)->>'success')::boolean,'initial signup');
  PERFORM pg_temp.assert((signup_for_session(b)->>'success')::boolean,'adjacent signup');
  PERFORM pg_temp.assert(signup_for_session(c)->'conflict_ids'=to_jsonb(ARRAY[a,b]),'old client cannot replace');
  PERFORM pg_temp.assert(confirm_session_signup(c,ARRAY[a])->'conflict_ids'=to_jsonb(ARRAY[a,b]),'missing consent');
  PERFORM pg_temp.assert(confirm_session_signup(c,ARRAY[a,b,b])->>'success'='false','duplicate consent');
  PERFORM pg_temp.assert(confirm_session_signup(full_id,ARRAY[a,b])->>'error'='Session full','capacity');
  PERFORM pg_temp.assert((SELECT count(*)=2 FROM session_signups WHERE user_id=get_current_user_id()),'kept both bookings');
  PERFORM pg_temp.assert(confirm_session_signup(c,ARRAY[b,a])->'replaced_session_ids'=to_jsonb(ARRAY[a,b]),'exact set in any order');
  PERFORM pg_temp.assert(confirm_session_signup(c,ARRAY[b,a])->'replaced_session_ids'='[]'::jsonb,'idempotent retry');
  PERFORM pg_temp.assert(confirm_session_signup(a,ARRAY[b])->'conflict_ids'=to_jsonb(ARRAY[c]),'changed booking requires confirmation');
  PERFORM pg_temp.assert((SELECT array_agg(session_id)=ARRAY[c] FROM session_signups WHERE user_id=get_current_user_id()),'only approved replacement');
END $$;
RESET ROLE;
ROLLBACK;
