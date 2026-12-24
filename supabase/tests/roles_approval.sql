\set ON_ERROR_STOP on
-- Regression tests for 00028_role_approval.sql: the YM-hierarchy approval matrix.
-- Persona-by-action tests; every RPC is called as `authenticated` with a JWT sub,
-- exactly like PostgREST. Rolls back; leaves nothing behind.
BEGIN;
CREATE FUNCTION pg_temp.assert(ok boolean, message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %', message; END IF; END;
$$;

CREATE TEMP TABLE P(name text PRIMARY KEY, uid uuid, authid uuid);   -- personas
CREATE TEMP TABLE G(key text PRIMARY KEY, id uuid);                   -- geography / cabinet ids
CREATE TEMP TABLE A(key text PRIMARY KEY, id uuid);                   -- role_assignments ids
CREATE TEMP TABLE T(code text PRIMARY KEY, id uuid);                  -- role type ids
INSERT INTO T SELECT code, id FROM public.role_types;
GRANT SELECT ON P, G, A, T TO authenticated, anon;

CREATE FUNCTION pg_temp.u(n text) RETURNS uuid LANGUAGE sql AS $$ SELECT uid FROM P WHERE name = n $$;
CREATE FUNCTION pg_temp.g(k text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM G WHERE key = k $$;
CREATE FUNCTION pg_temp.a(k text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM A WHERE key = k $$;
CREATE FUNCTION pg_temp.t(c text) RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM T WHERE code = c $$;

CREATE FUNCTION pg_temp.mk(n text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_auth uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users(id, email) VALUES (v_auth, lower(n) || '@youngmuslims.com');
  INSERT INTO P SELECT n, x.id, v_auth FROM public.users x WHERE x.email = lower(n) || '@youngmuslims.com';
END $$;

-- Owner-side fixtures: a verified role (an approver's standing) / a pending claim.
CREATE FUNCTION pg_temp.give(n text, c text, scope uuid DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.role_assignments(user_id, role_type_id, scope_id, start_date, verification_status, verified_by, verified_at)
  VALUES (pg_temp.u(n), pg_temp.t(c), scope, '2026-01-01', 'verified', pg_temp.u('super1'), now());
$$;
CREATE FUNCTION pg_temp.claim(k text, n text, c text, d date DEFAULT '2026-02-01') RETURNS void LANGUAGE sql AS $$
  WITH ins AS (
    INSERT INTO public.role_assignments(user_id, role_type_id, start_date)
    VALUES (pg_temp.u(n), pg_temp.t(c), d) RETURNING id)
  INSERT INTO A SELECT k, id FROM ins;
$$;
CREATE FUNCTION pg_temp.place(n text, col text, k text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('INSERT INTO public.memberships(user_id, %I) VALUES ($1, $2)', col) USING pg_temp.u(n), pg_temp.g(k);
END $$;

-- Run one statement as a persona, the way PostgREST would: role authenticated,
-- JWT sub = their auth id. Returns the jsonb result, or {raised: SQLSTATE}.
CREATE FUNCTION pg_temp.call(actor text, stmt text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', (SELECT authid::text FROM P WHERE name = actor), true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  EXECUTE stmt INTO r;
  EXECUTE 'RESET ROLE';
  RETURN r;
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'raised', SQLSTATE, 'error', SQLERRM);
END $$;
-- Load the version from a real inbox. The second admin can see all fixtures,
-- including those outside the deciding actor's authority.
CREATE FUNCTION pg_temp.version(k text) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.call('super2', format($q$SELECT to_jsonb(request_version)
    FROM public.list_role_requests('all') WHERE assignment_id = %L$q$, pg_temp.a(k))) #>> '{}'
$$;
CREATE FUNCTION pg_temp.email_of(n text) RETURNS text LANGUAGE sql AS $$ SELECT email FROM public.users WHERE id = pg_temp.u(n) $$;
CREATE FUNCTION pg_temp.exec(stmt text) RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN EXECUTE stmt; RETURN '{}'::jsonb; END $$;
CREATE FUNCTION pg_temp.ok(r jsonb) RETURNS boolean LANGUAGE sql AS $$ SELECT COALESCE((r ->> 'success')::boolean, false) $$;
CREATE FUNCTION pg_temp.status_of(k text) RETURNS text LANGUAGE sql AS $$
  SELECT verification_status FROM public.role_assignments WHERE id = pg_temp.a(k) $$;

-- ---------------------------------------------------------------------------
-- Fixtures: 2 regions, 4 subregions (one region-less), NeighborNets, cabinet.
-- ---------------------------------------------------------------------------
INSERT INTO G(key, id) SELECT k, gen_random_uuid() FROM unnest(ARRAY[
  'regA','regB','subA1','subA2','subA3','subA4','subB1','subX','nnA1a','nnA1b','nnA2a','nnB1a','nnXa',
  'dept1','dept2','team1','team2','team3']) k;
INSERT INTO public.regions(id, name, code) VALUES
  (pg_temp.g('regA'),'Region A','TA'), (pg_temp.g('regB'),'Region B','TB');
INSERT INTO public.subregions(id, region_id, name, code) VALUES
  (pg_temp.g('subA1'), pg_temp.g('regA'), 'Sub A1', 'TA1'),
  (pg_temp.g('subA2'), pg_temp.g('regA'), 'Sub A2', 'TA2'),
  (pg_temp.g('subA3'), pg_temp.g('regA'), 'Sub A3', 'TA3'),
  (pg_temp.g('subA4'), pg_temp.g('regA'), 'Sub A4', 'TA4'),
  (pg_temp.g('subB1'), pg_temp.g('regB'), 'Sub B1', 'TB1'),
  (pg_temp.g('subX'),  NULL,              'Sub X (no region)', 'TX');
INSERT INTO public.neighbor_nets(id, subregion_id, name) VALUES
  (pg_temp.g('nnA1a'), pg_temp.g('subA1'), 'NN A1a'), (pg_temp.g('nnA1b'), pg_temp.g('subA1'), 'NN A1b'),
  (pg_temp.g('nnA2a'), pg_temp.g('subA2'), 'NN A2a'), (pg_temp.g('nnB1a'), pg_temp.g('subB1'), 'NN B1a'),
  (pg_temp.g('nnXa'),  pg_temp.g('subX'),  'NN Xa');
INSERT INTO public.cabinet_departments(id, name, code) VALUES
  (pg_temp.g('dept1'), 'Test Dept 1', 'TD1'), (pg_temp.g('dept2'), 'Test Dept 2', 'TD2');
INSERT INTO public.cabinet_teams(id, department_id, name) VALUES
  (pg_temp.g('team1'), pg_temp.g('dept1'), 'Team 1'), (pg_temp.g('team2'), pg_temp.g('dept1'), 'Team 2'),
  (pg_temp.g('team3'), pg_temp.g('dept2'), 'Team 3');

SELECT pg_temp.mk(n) FROM unnest(ARRAY[
  'super1','super2','nc1','sgclaim','rcA','rcB','rcPending','srcA1','srcA2','nncA1b',
  'cSRC','cSRSG','cNNC','cNNC2','cNNCa2','cNNCnomem','cCT','cCTb',
  'dh1','cTL','tl1','cTM','cloudRepA','cCC','cCCx','cCustom','outsider','roleadmin3']) n;
SELECT pg_temp.assert((SELECT count(*) FROM P) = 28, format($f$all personas created (%s)$f$, (SELECT string_agg(name, $s$,$s$) FROM P)));

-- Super users and the standing of approvers (verified, as the real flow would leave them).
SELECT pg_temp.give('super1','role_admin'), pg_temp.give('super2','role_admin');
SELECT pg_temp.give('rcA','rc',pg_temp.g('regA')), pg_temp.give('rcB','rc',pg_temp.g('regB'));
SELECT pg_temp.give('srcA1','src',pg_temp.g('subA1')), pg_temp.give('srcA2','src',pg_temp.g('subA2'));
SELECT pg_temp.give('nncA1b','nnc',pg_temp.g('nnA1b'));
SELECT pg_temp.give('dh1','dept_head',pg_temp.g('dept1'));
SELECT pg_temp.give('tl1','team_lead',pg_temp.g('team1'));
SELECT pg_temp.give('cloudRepA','reg_cloud_rep',pg_temp.g('regA'));
SELECT pg_temp.claim('rcPending_rc','rcPending','rc');            -- pending only: no standing

-- Where the claimants live (geographic scope is derived from this).
SELECT pg_temp.place('cSRC','subregion_id','subA3'), pg_temp.place('cSRSG','subregion_id','subA4');
SELECT pg_temp.place('cNNC','neighbor_net_id','nnA1a'), pg_temp.place('cNNC2','neighbor_net_id','nnA1a');
SELECT pg_temp.place('cNNCa2','neighbor_net_id','nnA2a');
SELECT pg_temp.place('cCT','neighbor_net_id','nnA1a'), pg_temp.place('cCTb','neighbor_net_id','nnA1b');
SELECT pg_temp.place('cCC','subregion_id','subA1'), pg_temp.place('cCCx','subregion_id','subX');

-- The claims.
SELECT pg_temp.claim('nc1_nc','nc1','nc'), pg_temp.claim('sg_nssg','sgclaim','ns_sg');
SELECT pg_temp.claim('super1_nc','super1','ns_member');            -- a super user's OTHER claim
SELECT pg_temp.claim('cSRC_src','cSRC','src'), pg_temp.claim('cSRSG_srsg','cSRSG','sr_sg');
SELECT pg_temp.claim('cNNC_nnc','cNNC','nnc'), pg_temp.claim('cNNC2_nnc','cNNC2','nnc');
SELECT pg_temp.claim('cNNCa2_nnc','cNNCa2','nnc'), pg_temp.claim('cNNCnomem_nnc','cNNCnomem','nnc');
SELECT pg_temp.claim('cCT_ct','cCT','ct_member'), pg_temp.claim('cCTb_ct','cCTb','ct_member');
SELECT pg_temp.claim('cTL_tl','cTL','team_lead'), pg_temp.claim('cTM_tm','cTM','team_member');
SELECT pg_temp.claim('cCC_cc','cCC','cloud_coord'), pg_temp.claim('cCCx_cc','cCCx','cloud_coord');
INSERT INTO public.role_assignments(user_id, role_type_custom, start_date) VALUES (pg_temp.u('cCustom'), 'Social Media Lead', '2026-02-01');
INSERT INTO A SELECT 'cCustom_custom', id FROM public.role_assignments WHERE user_id = pg_temp.u('cCustom');

SELECT pg_temp.assert((SELECT max_per_scope FROM public.role_types WHERE code='nnc') = 1, 'precondition: one NNC per NeighborNet');

-- ---------------------------------------------------------------------------
-- A reviewer must see the current claim, including the derived location.
CREATE TEMP TABLE snapshot AS SELECT pg_temp.version('cCT_ct') AS version;
UPDATE public.memberships SET neighbor_net_id = pg_temp.g('nnA1b') WHERE user_id = pg_temp.u('cCT');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L)$q$,
  pg_temp.a('cCT_ct'), (SELECT version FROM snapshot))) ->> 'code' = 'stale_request', 'a move invalidates the reviewed scope');
UPDATE public.memberships SET neighbor_net_id = pg_temp.g('nnA1a') WHERE user_id = pg_temp.u('cCT');
UPDATE public.role_assignments SET role_type_id = pg_temp.t('rc') WHERE id = pg_temp.a('cCT_ct');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L)$q$,
  pg_temp.a('cCT_ct'), (SELECT version FROM snapshot))) ->> 'code' = 'stale_request', 'a changed role cannot be approved from an old card');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.reject_role(%L, %L, 'decline')$q$,
  pg_temp.a('cCT_ct'), (SELECT version FROM snapshot))) ->> 'code' = 'stale_request', 'a changed role cannot be rejected from an old card');
SELECT pg_temp.assert(pg_temp.status_of('cCT_ct') = 'pending', 'stale decisions do not change the request');
UPDATE public.role_assignments SET role_type_id = pg_temp.t('ct_member') WHERE id = pg_temp.a('cCT_ct');

-- National tier: super users only; nobody approves themselves
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('nc1_nc'), pg_temp.version('nc1_nc')))), 'super user verifies the National Coordinator claim');
SELECT pg_temp.assert(pg_temp.status_of('nc1_nc') = 'verified', 'claim is now verified');
SELECT pg_temp.assert((SELECT verified_by FROM public.role_assignments WHERE id = pg_temp.a('nc1_nc')) = pg_temp.u('super1'), 'verified_by is the approver');
SELECT pg_temp.assert(EXISTS (SELECT 1 FROM public.role_assignment_audit
  WHERE role_assignment_id = pg_temp.a('nc1_nc') AND reason = 'approved' AND actor_user_id = pg_temp.u('super1')
    AND old_row ->> 'verification_status' = 'pending' AND new_row ->> 'verification_status' = 'verified'), 'approval is audited with actor, reason, old and new');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('nc1_nc'), pg_temp.version('nc1_nc')))), 'verifying an already decided request fails');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('super1_nc'), pg_temp.version('super1_nc')))), 'a super user cannot approve their own claim');
SELECT pg_temp.assert(pg_temp.status_of('super1_nc') = 'pending', '...and it stays pending');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super2', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('super1_nc'), pg_temp.version('super1_nc')))), 'the other super user approves it');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('rcA', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('sg_nssg'), pg_temp.version('sg_nssg')))), 'a Regional Coordinator cannot verify a National Shura role');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('outsider', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('sg_nssg'), pg_temp.version('sg_nssg')))), 'a member with no role cannot verify anything');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('rcB', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('rcPending_rc'), pg_temp.version('rcPending_rc')))), 'a Regional Coordinator claim is super-user-only');

-- ---------------------------------------------------------------------------
-- Regional Coordinator -> Sub-Regional Coordinator (scope from membership)
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('rcB', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cSRC_src'), pg_temp.version('cSRC_src')))), 'an RC from another region cannot verify');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('rcPending', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cSRC_src'), pg_temp.version('cSRC_src')))), 'a merely-claimed (pending) RC has no authority');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cSRC_src'), pg_temp.version('cSRC_src')))), 'an SRC cannot verify an SRC');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('rcA', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cSRC_src'), pg_temp.version('cSRC_src')))), 'the RC of the region verifies the SRC claim');
SELECT pg_temp.assert((SELECT scope_id FROM public.role_assignments WHERE id = pg_temp.a('cSRC_src')) = pg_temp.g('subA3'), 'scope was derived from the claimant''s membership');

-- Approve WITH CHANGES: claimed Sub-Regional Secretary General, approver sets it to SRC.
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.verify_role(%L, %L, NULL, 'adjusted', %L)$q$, pg_temp.a('cSRSG_srsg'), pg_temp.version('cSRSG_srsg'), pg_temp.t('src')))), 'an SRC cannot approve-with-changes into a role they may not verify');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('rcA', format($q$SELECT public.verify_role(%L, %L, NULL, 'adjusted', %L)$q$, pg_temp.a('cSRSG_srsg'), pg_temp.version('cSRSG_srsg'), pg_temp.t('src')))), 'RC approves with changes');
SELECT pg_temp.assert((SELECT role_type_id FROM public.role_assignments WHERE id = pg_temp.a('cSRSG_srsg')) = pg_temp.t('src'), 'role type changed');
SELECT pg_temp.assert(EXISTS (SELECT 1 FROM public.role_assignment_audit
  WHERE role_assignment_id = pg_temp.a('cSRSG_srsg') AND reason = 'approved_with_changes' AND note = 'adjusted'
    AND (old_row ->> 'role_type_id')::uuid = pg_temp.t('sr_sg')), 'the original claim and the note are kept in the audit');

-- ---------------------------------------------------------------------------
-- SRC -> NeighborNet Coordinator; one NNC per NeighborNet
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA2', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNC_nnc'), pg_temp.version('cNNC_nnc')))), 'an SRC of another subregion cannot verify');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('rcA', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNC_nnc'), pg_temp.version('cNNC_nnc')))), 'an RC does not verify NNCs (that is the SRC''s job); super users can');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('cNNC', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNC_nnc'), pg_temp.version('cNNC_nnc')))), 'nobody verifies their own claim');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNC_nnc'), pg_temp.version('cNNC_nnc')))), 'the SRC verifies the NNC of their subregion');
SELECT pg_temp.assert((SELECT scope_id FROM public.role_assignments WHERE id = pg_temp.a('cNNC_nnc')) = pg_temp.g('nnA1a'), 'NNC scope is the claimant''s NeighborNet');
SELECT pg_temp.assert(pg_temp.call('srcA1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNC2_nnc'), pg_temp.version('cNNC2_nnc'))) ->> 'code' = 'slot_full', 'a second NNC for a filled NeighborNet is refused');
SELECT pg_temp.assert(pg_temp.status_of('cNNC2_nnc') = 'pending', '...and stays pending');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNCnomem_nnc'), pg_temp.version('cNNCnomem_nnc')))), 'a claimant with no membership cannot be routed to an SRC');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNCnomem_nnc'), pg_temp.version('cNNCnomem_nnc'))) ->> 'code' = 'needs_scope', 'super user is asked to choose a scope for an unplaced claimant');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L, %L)$q$, pg_temp.a('cNNCnomem_nnc'), pg_temp.version('cNNCnomem_nnc'), pg_temp.g('nnB1a')))), 'super user verifies it with an explicit scope');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.verify_role(%L, %L, %L)$q$, pg_temp.a('cNNC2_nnc'), pg_temp.version('cNNC2_nnc'), pg_temp.g('nnB1a')))), 'an approver cannot point a claim outside their own scope');

-- An approver who loses standing loses the power immediately.
UPDATE public.role_assignments SET end_date = CURRENT_DATE - 1 WHERE user_id = pg_temp.u('srcA2') AND role_type_id = pg_temp.t('src');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA2', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNCa2_nnc'), pg_temp.version('cNNCa2_nnc')))), 'an expired SRC cannot verify');
UPDATE public.role_assignments SET end_date = NULL, is_active = false WHERE user_id = pg_temp.u('srcA2') AND role_type_id = pg_temp.t('src');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA2', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNCa2_nnc'), pg_temp.version('cNNCa2_nnc')))), 'an inactive SRC cannot verify');
UPDATE public.role_assignments SET is_active = true, verification_status = 'pending', verified_by = NULL, verified_at = NULL WHERE user_id = pg_temp.u('srcA2') AND role_type_id = pg_temp.t('src');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA2', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNCa2_nnc'), pg_temp.version('cNNCa2_nnc')))), 'an SRC whose own role is back to pending cannot verify');
UPDATE public.role_assignments SET verification_status = 'verified', verified_by = pg_temp.u('super1'), verified_at = now() WHERE user_id = pg_temp.u('srcA2') AND role_type_id = pg_temp.t('src');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('srcA2', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cNNCa2_nnc'), pg_temp.version('cNNCa2_nnc')))), 'once restored, the SRC can verify again');

-- ---------------------------------------------------------------------------
-- NNC -> Core Team member (own NeighborNet only)
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('nncA1b', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCT_ct'), pg_temp.version('cCT_ct')))), 'an NNC of another NeighborNet cannot verify Core Team');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCT_ct'), pg_temp.version('cCT_ct')))), 'an SRC does not verify Core Team (the NNC does)');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('cNNC', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCT_ct'), pg_temp.version('cCT_ct')))), 'a verified NNC verifies Core Team of their NeighborNet');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('cNNC', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCTb_ct'), pg_temp.version('cCTb_ct')))), 'the same NNC cannot verify Core Team in the next NeighborNet');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('nncA1b', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCTb_ct'), pg_temp.version('cCTb_ct')))), '...that NNC can');

-- ---------------------------------------------------------------------------
-- Cabinet: Department Head -> Team Lead -> Team Member (scope chosen by approver)
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(pg_temp.call('dh1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cTL_tl'), pg_temp.version('cTL_tl'))) ->> 'code' = 'needs_scope', 'cabinet roles need the approver to choose the team');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('dh1', format($q$SELECT public.verify_role(%L, %L, %L)$q$, pg_temp.a('cTL_tl'), pg_temp.version('cTL_tl'), pg_temp.g('team3')))), 'a Dept Head cannot assign a team in another department');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('dh1', format($q$SELECT public.verify_role(%L, %L, %L)$q$, pg_temp.a('cTL_tl'), pg_temp.version('cTL_tl'), pg_temp.g('team2')))), 'a Dept Head verifies a Team Lead for a team in their department');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('tl1', format($q$SELECT public.verify_role(%L, %L, %L)$q$, pg_temp.a('cTM_tm'), pg_temp.version('cTM_tm'), pg_temp.g('team2')))), 'a Team Lead cannot add members to a different team');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('tl1', format($q$SELECT public.verify_role(%L, %L, %L)$q$, pg_temp.a('cTM_tm'), pg_temp.version('cTM_tm'), pg_temp.g('team1')))), 'a Team Lead verifies a Team Member of their own team');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('dh1', format($q$SELECT public.verify_role(%L, %L, %L)$q$, pg_temp.a('cNNC2_nnc'), pg_temp.version('cNNC2_nnc'), pg_temp.g('team1')))), 'cabinet and geography never cross: a Dept Head cannot verify an NNC');
-- A Team Lead claim has no team yet, so it must still REACH the Dept Heads who could approve it.
SELECT pg_temp.claim('cTL_inbox','cTL','team_lead','2026-04-01');
SELECT pg_temp.assert(pg_temp.call('dh1', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('cTL_inbox')::text, 'a Dept Head sees unscoped Team Lead claims in their inbox');
SELECT pg_temp.assert(NOT (pg_temp.call('outsider', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('cTL_inbox')::text), 'an ordinary member does not');
SELECT pg_temp.assert(NOT (pg_temp.call('nncA1b', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('cTL_inbox')::text), 'a geographic approver does not');
SELECT pg_temp.assert(NOT (pg_temp.call('srcA1', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('cNNCnomem_nnc')::text), 'an unplaced geographic claim is NOT shown to SRCs (it escalates to super users)');

-- ---------------------------------------------------------------------------
-- Cloud: Regional Cloud Rep -> Cloud Coordinator (subregion within the region)
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('cloudRepA', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCC_cc'), pg_temp.version('cCC_cc')))), 'the Regional Cloud Rep verifies a Cloud Coordinator in their region');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('cloudRepA', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCCx_cc'), pg_temp.version('cCCx_cc')))), 'a region-less subregion escalates: the Cloud Rep cannot verify it');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super2', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCCx_cc'), pg_temp.version('cCCx_cc')))), '...a super user can');

-- ---------------------------------------------------------------------------
-- Custom (typed-in) roles
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('rcA', format($q$SELECT public.reject_role(%L, %L, 'no')$q$, pg_temp.a('cCustom_custom'), pg_temp.version('cCustom_custom')))), 'only a super user may decide a custom role');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCustom_custom'), pg_temp.version('cCustom_custom')))), 'a custom role has to be mapped to a real type first');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L, %L, 'mapped', %L)$q$, pg_temp.a('cCustom_custom'), pg_temp.version('cCustom_custom'), pg_temp.g('team1'), pg_temp.t('team_member')))), 'a super user maps a custom role to a team member');
SELECT pg_temp.assert((SELECT role_type_custom IS NULL FROM public.role_assignments WHERE id = pg_temp.a('cCustom_custom')), 'custom text cleared once mapped (kept in audit)');

-- ---------------------------------------------------------------------------
-- Reject, revoke, re-request
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.reject_role(%L, %L, '   ')$q$, pg_temp.a('cNNC2_nnc'), pg_temp.version('cNNC2_nnc')))), 'rejecting needs a reason');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA2', format($q$SELECT public.reject_role(%L, %L, 'no')$q$, pg_temp.a('cNNC2_nnc'), pg_temp.version('cNNC2_nnc')))), 'an unauthorized approver cannot reject');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.reject_role(%L, %L, 'Already filled by the current NNC')$q$, pg_temp.a('cNNC2_nnc'), pg_temp.version('cNNC2_nnc')))), 'the SRC rejects the second NNC claim');
SELECT pg_temp.assert(pg_temp.status_of('cNNC2_nnc') = 'rejected', '...it is rejected, not deleted');
SELECT pg_temp.assert(EXISTS (SELECT 1 FROM public.role_assignment_audit WHERE role_assignment_id = pg_temp.a('cNNC2_nnc')
  AND reason = 'rejected' AND note = 'Already filled by the current NNC'), 'the rejection note lives in the (restricted) audit log');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.reject_role(%L, %L, 'again')$q$, pg_temp.a('cNNC2_nnc'), pg_temp.version('cNNC2_nnc')))), 'rejecting an already decided request fails');
SELECT pg_temp.assert(NOT public.has_permission(pg_temp.u('cNNC2'), 'conference.manage'), 'a rejected role grants nothing');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.verify_role(%L, %L)$q$,
  pg_temp.a('cNNC2_nnc'), pg_temp.version('cNNC2_nnc'))) ->> 'code' = 'stale_request', 'approval cannot undo a decline');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.reject_role(%L, %L, 'decline')$q$,
  pg_temp.a('cNNC_nnc'), pg_temp.version('cNNC_nnc'))) ->> 'code' = 'stale_request', 'decline cannot undo an approval');
-- The member can ask again by deleting the rejected row and claiming afresh (still pending, never verified).
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('cNNC', format($q$SELECT public.revoke_role(%L, 'x')$q$, pg_temp.a('cNNC_nnc')))), 'nobody revokes their own role');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA2', format($q$SELECT public.revoke_role(%L, 'x')$q$, pg_temp.a('cNNC_nnc')))), 'an unauthorized approver cannot revoke');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.revoke_role(%L, 'Stepped down')$q$, pg_temp.a('cNNC_nnc')))), 'the SRC revokes a verified NNC');
SELECT pg_temp.assert(pg_temp.status_of('cNNC_nnc') = 'rejected', '...it is no longer verified');
SELECT pg_temp.claim('cCT_ct2','cCT','ct_member','2026-03-01');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('cNNC', format($q$SELECT public.verify_role(%L, %L)$q$, pg_temp.a('cCT_ct2'), pg_temp.version('cCT_ct2')))), 'a revoked NNC can no longer verify others');

-- ---------------------------------------------------------------------------
-- assign_role (super-user portal): direct assignment, slot replacement
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.assign_role(%L, %L, %L)$q$, pg_temp.u('cNNC2'), pg_temp.t('nnc'), pg_temp.g('nnA1a')))), 'a super user assigns a verified NNC directly (slot is free again)');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.assign_role(%L, %L, %L)$q$, pg_temp.u('cNNC'), pg_temp.t('nnc'), pg_temp.g('nnA1a'))) ->> 'code' = 'slot_full', 'assigning into a filled slot is refused');
SELECT pg_temp.assert(jsonb_array_length(pg_temp.call('super1', format($q$SELECT public.assign_role(%L, %L, %L)$q$, pg_temp.u('cNNC'), pg_temp.t('nnc'), pg_temp.g('nnA1a'))) -> 'holders') = 1, '...and names the current holder');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.assign_role(%L, %L, %L, NULL, 'handover', true)$q$, pg_temp.u('cNNC'), pg_temp.t('nnc'), pg_temp.g('nnA1a')))), 'replace-holder succeeds');
SELECT pg_temp.assert((SELECT NOT is_active AND end_date = CURRENT_DATE FROM public.role_assignments
  WHERE user_id = pg_temp.u('cNNC2') AND role_type_id = pg_temp.t('nnc') AND verification_status = 'verified'), 'the previous holder was ended, not deleted');
SELECT pg_temp.assert((SELECT verification_status FROM public.role_assignments WHERE id = pg_temp.a('cNNC_nnc')) = 'verified', 'the existing (revoked) row was re-verified, not duplicated');
SELECT pg_temp.assert((SELECT count(*) FROM public.role_assignments WHERE user_id = pg_temp.u('cNNC') AND role_type_id = pg_temp.t('nnc')) = 1, 'no duplicate role rows');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.assign_role(%L, %L)$q$, pg_temp.u('super1'), pg_temp.t('nc')))), 'no self-assignment');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.assign_role(%L, %L, %L)$q$, pg_temp.u('outsider'), pg_temp.t('nnc'), pg_temp.g('nnA2a')))), 'an SRC cannot assign outside their subregion');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('srcA1', format($q$SELECT public.assign_role(%L, %L, %L)$q$, pg_temp.u('outsider'), pg_temp.t('nnc'), pg_temp.g('nnA1b')))) = false, 'an SRC cannot take a slot that is already filled either');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('outsider', format($q$SELECT public.assign_role(%L, %L, %L)$q$, pg_temp.u('roleadmin3'), pg_temp.t('role_admin'), NULL))), 'a regular member cannot assign anything');
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('rcA', format($q$SELECT public.assign_role(%L, %L)$q$, pg_temp.u('roleadmin3'), pg_temp.t('role_admin')))), 'only a super user can create a super user');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.assign_role(%L, %L)$q$, pg_temp.u('roleadmin3'), pg_temp.t('role_admin')))), 'a super user can add another');
SELECT pg_temp.assert(public.has_permission(pg_temp.u('roleadmin3'), 'roles.assign_any'), '...who immediately has the permission');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super2', format($q$SELECT public.revoke_role(%L, 'offboarded')$q$, (SELECT id FROM public.role_assignments WHERE user_id = pg_temp.u('roleadmin3'))))), 'another super user can remove them');
SELECT pg_temp.assert(NOT public.has_permission(pg_temp.u('roleadmin3'), 'roles.assign_any'), '...and the permission is gone');

-- ---------------------------------------------------------------------------
-- Member edits cannot restore a replaced or expired term.
INSERT INTO A SELECT 'former_nnc', id FROM public.role_assignments
  WHERE user_id = pg_temp.u('cNNC2') AND role_type_id = pg_temp.t('nnc') AND NOT is_active;
SELECT pg_temp.call('cNNC2', format($q$UPDATE public.role_assignments SET is_active = true, end_date = NULL
  WHERE id = %L RETURNING to_jsonb(id)$q$, pg_temp.a('former_nnc')));
SELECT pg_temp.assert(pg_temp.status_of('former_nnc') = 'pending', 'reactivation requires fresh approval');
SELECT pg_temp.assert(NOT public.can_act_on_role(pg_temp.u('cNNC2'), pg_temp.t('ct_member'), pg_temp.g('nnA1a')), 'replaced NNC cannot approve after reactivation');
SELECT pg_temp.assert(pg_temp.call('srcA1', format($q$SELECT public.verify_role(%L, %L)$q$,
  pg_temp.a('former_nnc'), pg_temp.version('former_nnc'))) ->> 'code' = 'slot_full', 'reapproval checks the occupied slot');
UPDATE public.role_assignments SET end_date = CURRENT_DATE - 1 WHERE id = pg_temp.a('cCT_ct');
SELECT pg_temp.call('cCT', format($q$UPDATE public.role_assignments SET end_date = NULL WHERE id = %L RETURNING to_jsonb(id)$q$, pg_temp.a('cCT_ct')));
SELECT pg_temp.assert(pg_temp.status_of('cCT_ct') = 'pending', 'extending an expired role requires fresh approval');

-- Legacy conference access still uses is_event_admin, which ignores status.
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.assign_role(%L, %L)$q$,
  pg_temp.u('outsider'), pg_temp.t('event_admin')))), 'super user grants conference access');
SELECT pg_temp.assert(public.is_event_admin(pg_temp.u('outsider')), 'grant activates legacy conference access');
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.revoke_role(%L, 'offboarded')$q$,
  (SELECT id FROM public.role_assignments WHERE user_id = pg_temp.u('outsider') AND role_type_id = pg_temp.t('event_admin'))))), 'super user revokes conference access');
SELECT pg_temp.assert(NOT public.is_event_admin(pg_temp.u('outsider')), 'revocation immediately ends legacy access');

SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.assign_role(%L, %L)$q$,
  pg_temp.u('outsider'), pg_temp.t('event_admin')))), 'same-day regrant reuses the revoked term');
SELECT pg_temp.assert(public.is_event_admin(pg_temp.u('outsider')), 'an explicit regrant restores access');

-- The inbox: each person sees only what they may decide
-- ---------------------------------------------------------------------------
SELECT pg_temp.claim('inbox_ct','outsider','ct_member');            -- no membership
SELECT pg_temp.place('outsider','neighbor_net_id','nnA1a');
SELECT pg_temp.claim('inbox_src','roleadmin3','src');
SELECT pg_temp.place('roleadmin3','subregion_id','subA2');
SELECT pg_temp.assert(pg_temp.call('super1', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('inbox_ct')::text, 'super user sees every pending claim');
SELECT pg_temp.assert(NOT (pg_temp.call('super1', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('super1_nc')::text), 'a super user does not see their own claims as actionable');
SELECT pg_temp.assert(pg_temp.call('cNNC', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('inbox_ct')::text, 'an NNC sees Core Team claims of their NeighborNet');
SELECT pg_temp.assert(NOT (pg_temp.call('nncA1b', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('inbox_ct')::text), 'an NNC of another NeighborNet does not');
SELECT pg_temp.assert(pg_temp.call('rcA', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('inbox_src')::text, 'an RC sees SRC claims in their own region');
SELECT pg_temp.assert(NOT (pg_temp.call('rcB', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$) ? pg_temp.a('inbox_src')::text), 'an RC of another region does not');
SELECT pg_temp.assert(jsonb_array_length(pg_temp.call('outsider', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$)) = 0, 'an ordinary member sees an empty inbox');
SELECT pg_temp.assert((pg_temp.call('cNNC', $q$SELECT to_jsonb(public.count_role_requests())$q$))::text::int
  = jsonb_array_length(pg_temp.call('cNNC', $q$SELECT coalesce(jsonb_agg(assignment_id), '[]') FROM public.list_role_requests('pending')$q$)), 'the badge count matches the list');
SELECT pg_temp.assert(pg_temp.call('outsider', $q$SELECT to_jsonb(public.count_role_requests())$q$)::text = '0', 'ordinary member count is 0');

-- ---------------------------------------------------------------------------
-- Assign by email (a person who has never signed in)
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(NOT pg_temp.ok(pg_temp.call('rcA', format($q$SELECT public.assign_role_by_email('newhire@youngmuslims.com', %L)$q$, pg_temp.t('nc')))), 'only super users can assign by email');
SELECT pg_temp.assert(NOT EXISTS (SELECT 1 FROM public.users WHERE email = 'newhire@youngmuslims.com'), '...and no profile was created for the refused call');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.assign_role_by_email('someone@gmail.com', %L)$q$, pg_temp.t('ns_member'))) ->> 'code' = 'bad_email', 'only @youngmuslims.com addresses are accepted');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.assign_role_by_email('not an email', %L)$q$, pg_temp.t('ns_member'))) ->> 'code' = 'bad_email', 'junk input is refused');
-- Brand-new address: a profile row is created and the role is verified at once.
SELECT pg_temp.assert(pg_temp.ok(pg_temp.call('super1', format($q$SELECT public.assign_role_by_email('  NewHire@YoungMuslims.com ', %L)$q$, pg_temp.t('ns_member')))), 'a super user assigns a role to a new email');
SELECT pg_temp.assert((SELECT count(*) = 1 AND bool_and(auth_id IS NULL) FROM public.users WHERE lower(email) = 'newhire@youngmuslims.com'), '...creating one unclaimed profile, address normalised');
SELECT pg_temp.assert((SELECT verification_status = 'verified' AND verified_by = pg_temp.u('super1') FROM public.role_assignments ra JOIN public.users u ON u.id = ra.user_id WHERE u.email = 'newhire@youngmuslims.com'), '...with the role verified by the super user');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.assign_role_by_email('newhire@youngmuslims.com', %L)$q$, pg_temp.t('ns_member'))) ->> 'created_profile' = 'false', 'a second assignment reuses the profile');
SELECT pg_temp.assert((SELECT count(*) = 1 FROM public.users WHERE lower(email) = 'newhire@youngmuslims.com'), '...and does not duplicate it');
-- An existing person is found by email, whatever the capitals.
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.assign_role_by_email(%L, %L)$q$, upper(pg_temp.email_of('outsider')), pg_temp.t('ns_member'))) ->> 'created_profile' = 'false', 'an existing person is matched by email, case-insensitively');
-- A refused assignment leaves no empty profile behind (single-holder role already filled).
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.assign_role_by_email('ghost@youngmuslims.com', %L)$q$, pg_temp.t('nc'))) ->> 'code' = 'slot_full', 'a filled single-holder role is refused');
SELECT pg_temp.assert(NOT EXISTS (SELECT 1 FROM public.users WHERE email = 'ghost@youngmuslims.com'), '...and the new profile is rolled back');
SELECT pg_temp.assert(pg_temp.call('super1', format($q$SELECT public.assign_role_by_email('ghost2@youngmuslims.com', %L)$q$, pg_temp.t('nnc'))) ->> 'code' = 'needs_scope', 'a place-based role with no place is refused');
SELECT pg_temp.assert(NOT EXISTS (SELECT 1 FROM public.users WHERE email = 'ghost2@youngmuslims.com'), '...also leaving no profile');
-- When they do sign in, the trigger claims the profile (names come from Google).
INSERT INTO auth.users(id, email) VALUES (gen_random_uuid(), 'newhire@youngmuslims.com');
SELECT pg_temp.assert((SELECT auth_id IS NOT NULL FROM public.users WHERE email = 'newhire@youngmuslims.com'), 'first sign-in claims the pre-created profile');
SELECT pg_temp.assert((SELECT count(*) = 1 FROM public.users WHERE lower(email) = 'newhire@youngmuslims.com'), '...without a second row');
SELECT pg_temp.assert(NOT has_function_privilege('anon', 'public.assign_role_by_email(text,uuid,uuid,date,text,boolean)', 'EXECUTE'), 'anon cannot assign by email');

-- ---------------------------------------------------------------------------
-- Direct API abuse: helpers are internal; anon is shut out
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(pg_temp.call('outsider', format($q$SELECT to_jsonb(public.can_act_on_role(%L, %L, NULL))$q$, pg_temp.u('outsider'), pg_temp.t('nc'))) ->> 'raised' = '42501', 'members cannot call the authority helper directly');
SELECT pg_temp.assert(pg_temp.call('outsider', format($q$SELECT to_jsonb(public.scope_within('region', %L, 'national', NULL))$q$, pg_temp.g('regA'))) ->> 'raised' = '42501', 'members cannot call scope helpers directly');
SELECT pg_temp.assert(NOT has_function_privilege('anon', 'public.verify_role(uuid,text,uuid,text,uuid)', 'EXECUTE'), 'anon cannot verify');
SELECT pg_temp.assert(NOT has_function_privilege('anon', 'public.assign_role(uuid,uuid,uuid,date,text,boolean)', 'EXECUTE'), 'anon cannot assign');
SELECT pg_temp.assert(NOT has_function_privilege('anon', 'public.list_role_requests(text)', 'EXECUTE'), 'anon cannot list requests');
SELECT pg_temp.assert(pg_temp.call('outsider', $q$SELECT to_jsonb(count(*)) FROM public.role_type_approvers$q$)::text::int = 10, 'members can read the approver map');
SELECT pg_temp.assert(pg_temp.call('outsider', $q$SELECT pg_temp.exec('DELETE FROM public.role_type_approvers')$q$) ->> 'raised' = '42501', 'members cannot rewrite the approver map');

-- ---------------------------------------------------------------------------
-- Moving house: a verified location-scoped role is re-checked
-- ---------------------------------------------------------------------------
SELECT pg_temp.assert(pg_temp.status_of('cNNC_nnc') = 'verified', 'precondition: cNNC is a verified NNC of NN A1a');
-- A coarser membership (subregion only) does not contradict a NeighborNet role.
UPDATE public.memberships SET neighbor_net_id = NULL, subregion_id = pg_temp.g('subA1') WHERE user_id = pg_temp.u('cNNC');
SELECT pg_temp.assert(pg_temp.status_of('cNNC_nnc') = 'verified', 'subregion-only membership inside the role''s subregion keeps the role');
-- Moving to a different subregion contradicts it.
UPDATE public.memberships SET subregion_id = pg_temp.g('subA2') WHERE user_id = pg_temp.u('cNNC');
SELECT pg_temp.assert(pg_temp.status_of('cNNC_nnc') = 'pending', 'moving elsewhere sends the role back to pending');
SELECT pg_temp.assert((SELECT verified_by IS NULL AND verified_at IS NULL FROM public.role_assignments WHERE id = pg_temp.a('cNNC_nnc')), '...clearing the old verifier');
SELECT pg_temp.assert(EXISTS (SELECT 1 FROM public.role_assignment_audit WHERE role_assignment_id = pg_temp.a('cNNC_nnc') AND reason = 'membership_changed'), '...and the reason is audited');
-- National roles never re-pend on a move.
INSERT INTO public.memberships(user_id, neighbor_net_id) VALUES (pg_temp.u('nc1'), pg_temp.g('nnB1a'));
SELECT pg_temp.assert(pg_temp.status_of('nc1_nc') = 'verified', 'national roles are unaffected by a membership change');

ROLLBACK;
\echo Role approval (00028) assertions passed.
