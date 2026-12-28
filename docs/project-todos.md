# YM App — Product Roadmap

## 2026-12-28 — Redesign: new brand look (PRs #134 to #146)

The app moves to the brand kit look: Royal, Obsidian, Snow and Jade; Figtree and Boldonse; square controls; rows in place of cards; compact page headers; a four-icon phone bar. The rules are in `CLAUDE.md`, `docs/technical/brand-tokens.md` and the live `/design` page.

**Merged to `main` on 2026-12-27 and 2026-12-28:**

- ✅ **[DONE]** #134 Visual regression test in CI, for `/login` only. Verified: CI `e2e` job.
- ✅ **[DONE]** #135 Brand tokens, fonts and the shared `Icon` component.
- ✅ **[DONE]** #136 Shared components restyled, and the `/design` page.
- ✅ **[DONE]** #137 App shell: phone bottom bar, wordmark, side menu.
- ✅ **[DONE]** #138 `PageHeader`, `PageSection`, `RowList` + `ListRow`, `StateMessage`.
- ✅ **[DONE]** #139 Docs screen.
- ✅ **[DONE]** #140 Finance, Home, onboarding steps 1 and 2, the Profile page frame.
- ✅ **[DONE]** #141 Attendee conference schedule and the Admin list pages.

All were verified with type check, lint and Vitest in CI. **None of the signed-in screens was checked in a browser with a real account.** That check is still open (see below).

**Merged to `main` on 2026-12-28:**

- ✅ **[DONE]** #142 Login for phone and desktop, and the legal page. Verified: CI, an independent review, and a real Google sign-in by the owner on a local build.
- ✅ **[DONE]** #143 Profile sections, Admin conference editor, shared states, side menu. Verified: CI, two independent reviews, and the owner's look at a local build. In this PR:
  - Profile sections (personal information, roles, projects, education, skills) rebuilt as rows. They are shared with `/people/[id]` in read-only mode. A closed entry is now out of the tab order.
  - Admin conference editor rebuilt (schedule, session panel, attendees, feedback, comments, info form, create and delete dialogs).
  - Icons: a square alert icon (`SquareAlert`, the app's own, because Lucide has none), plain `Check` for done, no icon circles.
  - Shared states for offline, session ended and no access (`src/components/layout/screen-states.tsx`). A member who is not an admin now lands on `/no-access` (QA finding 2026-07-08, "`/admin` denies with no feedback").
  - Side menu: a sliding Royal square on the current section. Phone menu sheet: no duplicate section list.
  - Verified: type check, lint, Vitest, an independent review of the diff, and screenshots of the Profile sections, side menu and phone sheet on a local preview page with sample data. **Not verified:** signed-in screens in a browser with a real account; the Admin conference editor in a browser.

  - Profile edit rules, decided by the owner on 2026-12-28: each role, project and school has its own Save and Cancel; a new entry stays open until Save or Cancel; Remove asks first, then removes and saves at once; an end date before the start date is blocked; the date of birth is typed as MM/DD/YYYY; the save bar looks raised.

- ✅ **[DONE]** #144 Failed removals of a role or project report a failed save. A changed project needs a start date. Verified: CI and an independent review.
- ✅ **[DONE]** #145 Owner answers from #143: `/profile` inside the app shell with a guard for unsaved changes, Log out asks first, focus tags as chips, "Add" on empty fields, Go live as an outline button. Verified: CI, an independent review, the owner's look at a local build.
- ✅ **[DONE]** #146 People and the person page rebuilt without role state: rows, one filter panel for phone and desktop, a fixed-width table, separate not-found and failed-load states. Verified: CI, an independent review, the owner's look at a local build.

**Still open for the redesign:**

- **[IN PROGRESS]** Slow page loads: a separate task measures the middleware and the page queries, then fixes the largest causes. `/people` loads the full directory on each visit.
- **[OPEN]** A failed load of the People list looks the same as an empty list (`fetchPeopleForDirectory` returns `[]` on an error).
- **[BLOCKED on #123]** Role state on People and the person page (waiting and verified labels, highest verified role first), the role request screens, onboarding step 3. They wait for #123 (verified roles), which waits on its author.
- **[OPEN]** A signed-in browser check of all rebuilt screens at 375, 393, 430 and 1280px, as a member and as an admin.

## 2026-12-27 — Fixes and tests merged before the redesign (PRs #128 to #133)

- ✅ **[DONE]** #128 Profile save: a failed save stays visible with a retry, and a second submit is blocked. Verified: Vitest (`floating-save-bar.test.tsx`).
- ✅ **[DONE]** #129 People: initials show when a member photo fails to load. Verified: Vitest (`member-avatar.test.tsx`). This covers the fallback part of P2 #26 (avatar URL rot); copying photos to storage is still open.
- ✅ **[DONE]** #130 Admin schedule: one pane at a time on phones. Verified: Vitest (`ScheduleEditor.test.tsx`).
- ✅ **[DONE]** #131 Test that pins the side the session sheet opens from.
- ✅ **[DONE]** #132 Docs: tests for external links, and links that open in a new tab say so to screen readers.
- ✅ **[DONE]** #133 Sign-in and onboarding: small accessibility and redirect fixes.

## 2026-12-21 — Database security guards (#82, split out of #106)

- **[IN REVIEW] Migration `00026_security_audit_guards.sql` (NOT applied to prod, needs owner approval):** organization reads now require a linked `@youngmuslims.com` profile (an outside Google account could otherwise read the directory straight from Supabase), members can no longer rewrite their own email/login link, system roles (Event Admin) can't be deleted or retagged by their holder (#47's fix), and signed-out callers can't run the session RPCs. Tests: `supabase/tests/security.sql`, run by the new Database regression workflow. Before applying live: run `supabase/audits/access-inventory.sql` read-only, back up, apply, then check sign-in, onboarding, profile save and the directory as a member and an admin.

## 2026-12-21 — Login sticks on "Signing in…" (intermittent)

✅ **[DONE — code, pending a real Google sign-in run]** Sign-in now exchanges the Google ID token in a server action (`signInWithGoogle`), so the session cookies are set on its response and the next page load is already signed in. This removes the browser auth-lock race and the two competing client redirects on `/login`. Middleware now sends a signed-in member from `/login` to `?next=` or `/home` (GET only, skipped when `?error=` is present). Middleware preserves refreshed session cookies on the login redirect. A stalled exchange offers a retry after 30 seconds that reloads the same login URL and ignores late callbacks. Verified with Vitest, type checking, lint, a production build and a local Chrome test using a simulated Google response and stalled POST. **Still open:** confirm in a browser that the hang is gone; Google's optional `nonce` against token replay.

## 2026-10-19 — Issue templates (#80)

- ✅ **[DONE — implementation]** Added GitHub forms for bugs, features, parent initiatives and implementation tasks/sub-issues. Required fields capture reproducibility or acceptance/verification, and the contributor guide explains native hierarchy. YAML and form structure validated locally. **Pending:** merge to main so the issue chooser can display them; no existing issue or board ownership was changed.

> **Immediate goal: get the app working to test live at a convention on ~July 14 2026 (2 weeks away).** Prioritize "does it work for real users" over full production hardening. Work top-down: items are ordered by priority within each tier (P0 → P2). Audit-surfaced items are tagged `[AUDIT]` with file:line references.

## Confirmed product decisions (do not relitigate)

- **Access is `@youngmuslims.com`-only, by design.** Every user has a youngmuslims.com Google account; no alumni/external login. The auth domain gate is correct, not a gap.
- **`legal-lol` route stays as-is.** No real legal/privacy pages.
- **PostHog is the error-monitoring + analytics tool.** No separate Sentry.
- **No communications plan.**
- **Intra-org PII visibility is acceptable.** Internal staff seeing each other's phone / personal email / ethnicity / DOB is fine; no field-level restriction needed.
- **Freeze deploys to `main` during the convention weekend.** Avoids the PWA service worker swapping versions in attendees' open sessions mid-check-in (the optional reload-prompt code fix stays at P2 #28).

## Data population model (how real data gets in)

There is **no bulk import** and **no data-model validation step**. Real org data enters three ways:

1. **Users** — created by the Google Workspace sync (`scripts/sync-google-users.ts`: writes email + first/last name + avatar) and/or on first login via the auth trigger. No manual user import. **Status: 1,823 real users already loaded in prod** — the sync has run.
2. **Roles + memberships** — **self-selected by each user during onboarding** (`onboarding.ts` saveStep3 = `role_assignments`, saveStep2 = membership). NOT imported. **Status: only ~8 memberships / ~18 role_assignments exist** — because real users can't place themselves until the real geography seed lands (#1).
3. **Geography (regions / subregions / neighbor_nets)** — **owner-maintained seed data** (P0 #1). **Status:** placeholders removed in the 2026-07 squash; `seed.sql` now seeds `role_types` only. Real geography still owner-pending — the top remaining blocker.

## Branching & Environments

Single environment — no `dev`/`staging`. Cut `feature/*` from `main`; test on the **Netlify deploy preview**; merge to `main` (production). **Host is Netlify** (`netlify.toml` is source of truth). Migrations apply directly to the one Supabase project — review carefully and **back up before applying** (P0 #7 / P1 #10).

---

# 🚀 MVP — Required to Launch

## P0 — Launch blockers (ordered by dependency / lead time)

> **⭐ [P0 · TOP PRIORITY — FINAL GO-LIVE TASK] Set up all data for the YMLC conference — conference is ~2026-07-12 (5 days out, as of 2026-07-07).** Stand up everything the app needs to run the conference live: the `conferences` row (scope / dates / timezone), its `sessions` + schedule, and any attendee/roster setup. This is the **last** task to execute — do it immediately before the conference, *after* every upstream dependency is in place:
> - **Geography seed** (#1 below) — ✅ **DONE:** PR #33 **merged** (git `b6e86f8`); DB verified live 2026-07-08 = **4 regions / 22 subregions / 118 neighbor_nets**.
> - **Google Workspace sync re-run** — ✅ **DONE:** `users` verified at **1,826 rows** 2026-07-08 (sync has run). Note only **2** rows have a non-null `auth_id` (i.e. have logged in + been linked); the rest self-heal on first login.
> - **Roles / memberships** — self-selected during onboarding; NNC/leadership seeding (see the deferred `role_assignments` follow-up) also depends on the sync.
>
> Treat this as the final data-readiness checklist for go-live.

1. **[P0] Real geography seed + prod DB clean before convention** — (a) **Geography seed** ✅ **[DONE]** via PR #33 (merged, git `b6e86f8`); verified live 2026-07-08: **4 regions / 22 subregions / 118 neighbor_nets** seeded. Onboarding NeighborNet selection is now unblocked. (b) **DB wipe scope** — ⚠️ **still open (decision).** Live counts 2026-07-08: **86 role_assignments, 2 memberships, 0 conferences** (mostly test-account data). Decide whether to wipe the test role_assignments/memberships; the **1,826** Google-sync'd real users should stay. **Back up prod before any wipe.** (A real membership pointing at a NN blocks deleting that NN.)

2. ✅ **[DONE] Privilege escalation — self-granted Event Admin** (PR #22, merged) — `00016` applied + **verified enforced on prod** (impersonation test rejected the self-grant). `WITH CHECK` on role_assignments INSERT/UPDATE excludes `category='system'`; `fetchRoleTypes()` filters system roles out of the picker. *Open follow-up: `people.ts:156` directory filter still lists "Event Admin" (read-only search; product decision — not a security issue).*

3. ✅ **[DONE] Broken migration history** (PR #24, merged) — `sort_order` moved into `00003`'s CREATE, redundant `ADD COLUMN` dropped from `00010`; the numbered sequence now matches `_run_all.sql`. *(Static-verified; a full fresh-replay against a shadow DB is still worth doing — see P1 #11.)*

4. ✅ **[DONE] Email case-sensitivity in the auth trigger** (PR #23, merged) — `00017` applied + verified on prod: **21 real users' uppercase emails normalized** (0 case-duplicates), `lower(email)` unique index added, trigger now matches + normalizes case-insensitively, sync script normalizes at the source.

5. ✅ **[DONE — rescoped] Onboarding write resilience** (PR #25, merged) — investigation found the resilience was **already built** (retry banner + `flushPendingSaves` blocks completion on a failed save). The real defect was a one-line banner that falsely claimed browser persistence — fixed. localStorage persistence + resume-to-last-step were cut as YAGNI for single-sitting onboarding. *Known limitation (left as-is): only the last failed background save is retried at completion (needs two failures in one session to bite).*

6. ✅ **[DONE] Production OAuth + Google authorized origins** — prod domain added to **Authorized JavaScript Origins** on the Google Cloud OAuth client and the Supabase Auth **Site URL** updated. Because login uses `signInWithIdToken` (Google Identity Services), JS-origins were the only cutover dependency — no redirect URIs involved.

7. ✅ **[DONE] Custom domain + single host** — **Netlify** chosen as the sole host; app served at **`app.youngmuslims.com`** (subdomain, not apex) with DNS managed via Squarespace and SSL provisioned. OAuth origins updated to match (#6).

8. ✅ **[DONE] Upgrade Supabase to Pro tier** `[AUDIT]` — ⚠️ **Confirmed FREE in the dashboard 2026-06-30** (project `ym-app-dev`) — this is now a hard blocker, not just a check. A Free-tier project **auto-pauses after ~7 days of inactivity** (prod goes fully offline) and has no PITR. **Before upgrading, verify `ym-app-dev` is the same project the prod Netlify env (`NEXT_PUBLIC_SUPABASE_URL`) points at** — the URL Config in #7 was set on `ym-app-dev`, so if prod points elsewhere that work landed on the wrong project. Upgrading also enables daily backups for P1.

9. **[P0] Manual RLS policy review** — ✅ the role self-assignment path (#2) is now **verified enforced on prod**. **Still open:** the `check_in_code` column read by attendees (`00013:421-430` — column-stripping in the query is cosmetic, so any attendee can read every session's check-in code and forge check-ins). Re-sweep the rest against real users once more onboard.

   **2026-10-19 #82 dependency remediation:** ✅ **[DONE — compatible updates]** Updated framework/test/native/realtime dependency chains and patched nested PostCSS/parser versions. Full scan reduced from 90 advisories (46 high) to one unpatched build-tool advisory (`braces`); production scan reports zero. 375 tests/coverage, production build, typecheck, lint and image/WebSocket smoke checks pass; Bun 1.2.21 frozen install verified. See `docs/security/dependency-remediation-2026-10-19.md`. **2026-12-16:** newer advisories broke the critical CI audit again; Next.js is now 15.5.31 and `cross-spawn` is pinned to 7.1.2, zero critical remain. **Still open:** 7 newer high advisories (`dompurify`, `ws`, `undici`, `launch-editor`), upstream braces fix, security review/merge and the live database acceptance from PR #106.

10. **[P0] End-to-end auth flow test** — manual, owner-assigned gate: confirm sign-in → onboarding (roles + membership saved) → directory works on the prod domain with a real account, immediately before go-live. *Update (this session): the sign-in → onboarding **save** path was verified on prod — the `auth_id`-link bug (#37) that made every save fail is fixed (the failing `auth_id` lookup went 406 → 200). Full gate still open: needs geography seed (#1) so roles + membership can actually be picked, then a real end-to-end run before go-live.*

36. **[P0] Reassess + simplify onboarding flow** — ⚠️ **Convention July 14 2026 (2 weeks).** Current 7-step flow is too clunky and long for first-time users at the convention. **Scope cap:** identify which steps can be combined or cut to reach ≤ 4 steps; get owner sign-off on the reduced flow before implementing. Do not redesign open-endedly. **2026-12-21:** ✅ **[DONE — code, pending live run]** (PR #119, merged) Owner decision: first login is now **2 questions — subregion, NeighborNet** — each with an **Other / N/A** option so a missing list entry never blocks entry. Role, phone, personal email, nationality and date of birth are no longer asked at entry; they stay editable on `/profile`. "Other" subregion skips the NeighborNet question; a real subregion with "Other" NeighborNet saves a subregion-level membership (directory + profile save handle it). The Part-2 **profile-completion gate and strip are unmounted** (`app-shell.tsx`) — no feature is blocked on profile completeness; the components and `/complete-profile` are left in place for later. Onboarding no longer writes any `role_assignments` — roles come only from `/profile` until the fuller roles system exists. Verified: vitest (flow + `completePart1Onboarding` writes), tsc, lint. **Still open:** a real signed-in run against the live DB; the fuller roles system + historical-role entry (later); post-onboarding location editing (#40).

37. ✅ **[DONE] Onboarding saves failed — `auth_id` never linked** (PR #29, merged + verified in prod) — root-caused live: onboarding writes call `getUserId(auth_id)`, but `public.users.auth_id` was `NULL` for any user whose row was (re)synced after their first login. The `on_auth_user_created` trigger only links on the **first-ever** `auth.users` insert, so returning/re-synced users never got re-linked → `getUserId` returned 0 rows (**406 / PGRST116** → "User not found") → every save hit the generic failure banner. Fix: service-role self-heal in middleware (`claimUserByEmail`, `src/lib/supabase/claim-user.ts`) links the row by normalized email on the next request — required because RLS (`auth_id = auth.uid()`) blocks a client-side link on a `NULL`-`auth_id` row. Also closed the telemetry gap: `onboarding_error` now fires on the previously-silent `{success:false}` save/flush paths (error strings only, no PII). Verified end-to-end on prod — the failing `auth_id` lookup returns 200 and onboarding saves succeed. *Scope note: self-heal covers `NULL` `auth_id` only; a row with a stale/mismatched `auth_id` is a separate case.*

## P1 — Required for a safe, credible launch

11. **[P1] Database backups + migration safety** `[AUDIT]` — confirm daily backups (needs Pro, #8); **document and rehearse one restore end-to-end**. Add a shadow-DB step (apply the full migration set to a throwaway Postgres on each PR) so ordering/idempotency breaks fail before prod, and write a per-migration rollback procedure. *With one environment, a bad direct-to-prod migration has no safety net.*

12. **[P1] Automated tests for the write paths** `[AUDIT]` — onboarding is now the sole source of roles/memberships, so this is high-value. Using the proven `loadRoster.test.ts` client-mock pattern, add a vitest suite for `onboarding.ts` (assert exact insert/update payloads per step — `saveStep3` role_assignments incl. end_date nulling, `saveStep2` membership update-vs-insert, `completeOnboarding`) and for `profileService.saveProfile` (upsert payload shape; deletes only after successful upsert). Remove `src/lib/supabase/**` from the coverage exclude for `onboarding.ts`.

13. **[P1] Verify home / finance / docs content** `[AUDIT]` — *these are fully-built, shipping features, NOT stubs.* Do **not** hide or stub. Verify content is current: finance officers/dates (`FINANCE_DEPARTMENT.cfo`), the Jotform form ID, and the SOP/Drive links (link rot).

14. **[P1] Fix user-visible correctness bugs:**
    - `loadRoster` drops users who checked in but never signed up (`loadRoster.ts:49`)
    - `roomConflict` false-positive overlap warnings from an ISO format mismatch (`SessionPanel.tsx:473`)

15. **[P1] Directory pagination + scale** `[AUDIT]` — `fetchPeopleForDirectory` runs `.from('users').select('*')` with no pagination and filters client-side; won't scale once the Google sync loads the full org. Add server-side pagination + search (`range()` + `ilike`/FTS), select only the columns the list needs, and load-test `/people` with thousands of seeded rows.

16. ✅ **[DONE] PostHog — analytics + error monitoring** (PR #28, pending merge) — full suite wired: event tracking (onboarding funnel, profile, people directory, admin), error capture (`instrumentation.ts` `onRequestError` + `error.tsx` + `global-error.tsx`), session replay (all sessions, console logs enabled), user identity (`identify`/`reset` in `AuthContext`), OTel logs to PostHog Logs (`src/lib/posthog/logger.ts`). Middleware errors replaced. `NEXT_PUBLIC_POSTHOG_KEY` + `NEXT_PUBLIC_POSTHOG_HOST` needed in Netlify env vars. *Follow-up items: see P2 #30–#33.*

17. **[P1] Security headers / CSP** `[AUDIT]` — add a `headers()` block (next.config or `netlify.toml [[headers]]`): `X-Frame-Options: DENY` / `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, HSTS, and a CSP allowing self + the Supabase URL for `connect-src`.

18. **[P1] Branded 404** `[AUDIT]` — add `not-found.tsx`; today `notFound()` (deleted/stale conference links) renders Next's bare 404 outside the app shell with no way back.

19. **[P1] Mobile QA pass** — verify 375 / 393 / 430px; fix admin `grid-cols-2` desktop-only layout (`ScheduleEditor.tsx:193`) and the `/finance` Jotform 4000px iframe height on mobile.

20. **[P1] Branch protection on `main`** — make the existing CI gate blocking (it already runs lint + tsc + audit + vitest + build + Playwright): require passing CI + 1 review, no direct pushes.

21. **[P1] Root `README.md`** — setup, env vars, contributor onboarding.

22. **[P1] PWA manifest + CI Node pin** `[AUDIT]` — add the two missing `/screenshots/*.png` (or remove the block) and fix `theme_color` to `#254FA0` in `manifest.json`; pin CI Node to match `netlify.toml` `NODE_VERSION=20`.

40. **[P1] Let members set or change their location after onboarding** — surfaced by the PR #119 review (2026-12-21). `/profile` has no subregion / NeighborNet field (`PersonalInfoSection.tsx`; `subregionId` / `neighborNetId` are form-state passthrough only), so a member who picked **Other / N/A** at first login, picked the wrong place, or later joins a NeighborNet cannot fix it — it takes a manual DB edit. Add a location field to the profile (reuse the onboarding pickers + `saveStep2`, which already writes one geography column and clears the others). Also make the remaining NeighborNet-only readers handle subregion-level memberships: the member picker (`src/lib/supabase/queries/users.ts`) and the profile form loader (`src/lib/supabase/queries/profile.ts`). The directory and home already do.

## P2 — Strongly recommended (descope only if the week forces it)

23. **[P2] Manual onboarding smoke test** — run all 7 steps with a real account, confirming roles + membership land correctly; include a deliberately interrupted/failed-write run.
24. **[P2] Accessibility quick pass** — keyboard nav + obvious screen-reader gaps on auth, onboarding, directory.
25. **[P2] Block client-set onboarding flag** `[AUDIT]` — the `users` UPDATE policy has no `WITH CHECK`, so a user can PATCH `onboarding_completed_at` directly (self-inflicted only). Add a `WITH CHECK`/trigger. *Migration written (`supabase/migrations/00002_users_onboarding_immutable.sql`): `BEFORE UPDATE OF onboarding_completed_at` trigger silently preserves OLD when already set (retries of `completeOnboarding` are no-ops instead of raising), and a `BEFORE INSERT` trigger forces the column to NULL on first row create. **Still pending: apply to remote** via native `psql` (see the ym-db-changes skill). Scope note: this blocks rewriting/clearing the flag, not premature setting — the legit completion path is still NULL → now() from the client, so the "user marks themselves complete before finishing steps" edge is not covered by this migration.* **2026-12-21: confirmed still NOT applied on prod** — the only trigger on `public.users` is `update_users_updated_at`, and a plain `UPDATE ... SET onboarding_completed_at = NULL` on a completed row succeeded. So any signed-in member can currently reset or forge their own flag. Apply `00002` (and `00026`, see the top of this file) to close it.
39. **[P2] Harden `role_assignments` DELETE RLS against self-deleting system roles** `[AUDIT]` — the DELETE policy only checked ownership (`user_id = get_current_user_id()`), so a user could delete their own admin-granted **system** role (e.g. Event Admin) via a direct API call; INSERT/UPDATE already block self-managing system roles. Baseline hardened in `00001_initial_schema.sql` (same `NOT EXISTS (… category='system')` guard added to the DELETE `USING`) — **PR #47**. **Still pending: apply to remote** via native `psql` (DROP + CREATE POLICY; see the `ym-db-changes` skill). Client-side backstop already live in prod (`writableRoles()` filtering, PR #45); this is the DB-level hard guard. No type regen needed (RLS policies don't affect generated types).

26. **[P2] Avatar URL rot** `[AUDIT]` — Google photo URLs in `avatar_url` expire; unclaimed members' avatars will 404 over time. Copy to Supabase Storage at sync time or resolve live; verify the initials fallback.
27. **[P2] Audit trail for destructive admin actions** `[AUDIT]` — `remove_attendee` (SECURITY DEFINER cascade), role grant/revoke, and conference publish are unlogged. Add an insert-only audit table (actor, action, target, timestamp).
28. **[P2] Service-worker update UX** `[AUDIT]` — `sw.js` `skipWaiting()`+`clients.claim()` swaps JS in open tabs mid-session with no reload prompt. Add a "new version — reload" toast (Sonner is global). *Mitigated for the convention by the deploy freeze (see Confirmed decisions).*

38. **[P2 · POST-LAUNCH] CSP: drop `'unsafe-inline'` + `'unsafe-eval'` via nonce middleware** — the CSP added in `netlify.toml` keeps both unsafe-* in `script-src` because Next.js App Router relies on inline flight scripts. This nullifies the XSS-mitigation value of the CSP: the other allowlisted origins (Google GSI, PostHog, Jotform, Supabase) are moot while inline scripts execute freely. Fix: generate a per-request nonce in `src/middleware.ts`, stamp it on every `<Script>` tag (Next.js supports this via `experimental.nonce`), and rewrite the CSP response header to `script-src 'nonce-<value>' 'strict-dynamic' …` instead of `'unsafe-inline' 'unsafe-eval'`. Moves the CSP out of static `netlify.toml` and into the app so it travels with the code and can be composed from `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_POSTHOG_HOST` for exact-host allowlisting (a follow-up to the current wildcard `*.supabase.co` / `*.posthog.com` compromise). Larger change than a header edit — deferred until post-convention.
29. **[P2] Bulk email copy** `[AUDIT]` — `CopyEmailsButton` copies every member's email in one click. Internal-staff directory, so likely fine; decide keep vs remove.

30. ✅ **[DONE] PostHog — remove noisy middleware_request log** — removed from `src/lib/supabase/middleware.ts` (PR #29).

31. ✅ **[DONE] PostHog — `forceFlush()` in route handlers** — only `sync-google-users/route.ts` calls `getPostHogServer()` and it already flushes before every return. No other route handlers to audit.

32. ✅ **[DONE] PostHog — source maps upload** (PR #29) — `productionBrowserSourceMaps: true` in `next.config.ts`; production build runs `(posthog-cli sourcemaps inject && upload || true) && find .next -name '*.map' -delete` — upload is non-fatal (graceful degradation if key is missing), maps are always deleted from the deploy artifact regardless. `posthog-cli@0.2.4` pinned in `devDependencies`. **Action required:** add `POSTHOG_CLI_PERSONAL_API_KEY=phx_...` to Netlify environment variables (PostHog → Settings → Personal API keys — different from the project token).

33. **[P2] PostHog — set up onboarding funnel dashboard** — manual PostHog UI task. Steps: (1) PostHog → Insights → New insight → Funnel; (2) Add step: event `onboarding_step_completed` filtered by `step = 1`, label "Step 1"; repeat for steps 2–6; (3) Add final step: event `onboarding_completed`, label "Complete"; (4) Set date range to "Since launch"; (5) Save as "Onboarding Funnel". This is the highest-value analytics view post-launch.

34. *(Merged into #1 — convention deadline + DB wipe scope folded there.)*

35. *(Merged into #1 — Google Sheet URL and migration number folded there.)*

36. *(Moved to P0 section.)*

---

## QA sweep findings (2026-07-08) — see `docs/qa/findings-2026-07-08.md`

Full authenticated click-through (desktop 1280 + mobile 393, negative tests) on `feature/app-qa-testing`. Re-runnable script at `docs/qa/manual-test-plan.md`. Highlights (10 findings; none S1):

- **[S2] Profile inline fields don't commit on Tab/blur** (`InlineEditField.tsx`) — only Enter / mouse-click-outside commit; keyboard users get stuck and lose edits. Convention-relevant (mobile keyboards). *Onboarding is unaffected — it uses standard inputs.*
- **[S3] Role/project start dates accept future dates** while marked "Current"/"ongoing" (e.g. "Mar 2030 – Present"). Add ≤-today constraint + end≥start.
- **[S3] PWA manifest**: two `screenshots` 404 (console error every page) + `theme_color` `#3b5ba5` not brand `#254FA0` → folds into **P1 #22**.
- **[S3] Profile a11y**: 16 unlabeled inputs / 4 missing id-name (`InlineEditField` label not wired) → **P2 #24**.
- **[S3] Finance Jotform** fixed 2,781px iframe height on mobile (no auto-resize) → **P1 #19**.
- **[S4] Nits**: `/admin` denies with no feedback (✅ **[DONE]** 2026-12-28: non-admins land on `/no-access`, in the Profile and Admin editor PR); person not-found header says "Error"; directory toolbar hidden at mobile width; duplicate `auth_id→id` query on `/people`.
- **Passed**: phone validation (letters stripped, incomplete blocked with inline error), gibberish search empty state, bad/malformed-UUID profile not-found (no 500), DOB date bounds.
- **Coverage gaps** (blocked): admin/conference editor (account not event-admin), attendee conference view (0 conferences), live onboarding walkthrough (already onboarded + read-only DB MCP), logout (would kill the manual-login session).

### Decisions to consider (surfaced by the QA sweep — owner's call, not bugs)

- **[CONSIDER] Admin access model + denied-access feedback (was F-06).** `/admin` correctly redirects non-admins to `/home`, but silently. Two open questions: (a) *which roles* should have admin — e.g. should Sub-Regional Secretary General see it at all, or only Event Admins? and (b) should a denied direct-navigation to `/admin` show a "you don't have access" toast instead of a silent bounce? Today only someone typing the URL hits this (no nav link for non-admins). Decide the intended privilege model before adding any feedback.
- **[CONSIDER] Directory filtering on mobile (was F-09).** The `/people` toolbar (Filter, card/table toggle, Copy emails) is intentionally hidden below the mobile breakpoint (`{!isMobile && …}`) — only Search shows. Given the convention is phone-heavy, decide whether attendees should be able to **filter** the directory on a phone (search alone may be enough, or Filter could move into a bottom-sheet/drawer). Purely a UX scope call.

---

# 🔮 Future Roadmap (post-MVP)

## Quality & Test Hardening (begin right after launch)

### 2026-10-19 — Shared developer workflows (#87)

- ✅ **[DONE — implementation]** Added repository skills for code review, regression testing, browser verification and release readiness. Corrected the existing database skill's stale disposable-DB assumption and reset/ledger-rewrite workflow; the shared project is live and populated. Both project skill directories reference one canonical copy. Frontmatter/naming validated and repository commands/references reviewed. No global skill installation or production workflow execution was performed. Adoption by the team follows merge.

- Authenticated onboarding E2E (un-skip `e2e/onboarding.spec.ts:29`) — **first item post-launch**; every merge to prod is unguarded until then. Needs a seeded test user + `storageState` fixture.
- Authenticated auth E2E — signed-in redirects, domain validation (un-skip `e2e/auth.spec.ts:61`)
- Component tests for onboarding steps 2–5, 7
- Raise coverage thresholds toward 80% (currently floored at ~3% in `vitest.config.mts`; ratchet up as tests land)
- Bundle-size check in CI (warn on significant growth)

### Remaining admin-schedule findings (smaller / latent)

- `composeTzIso` DST spring-forward off-by-one writes the wrong UTC instant (US tz, 02:00–07:00 second Sunday of March) — pinned `it.skip` in `datetime.test.ts` (`datetime.ts:19`)
- `pendingSavedId` can clobber deliberate navigation between save and refresh (`ScheduleEditor.tsx:79`); also needs a timeout fallback (`ScheduleEditor.tsx:73`)
- Dirty flag stays true after a successful save until refresh → spurious discard dialog (`SessionPanel.tsx:411`)
- DeleteMode async promise not cancelled on unmount (`SessionPanel.tsx:821`)
- `dateOk` silently disables Save with no field-level error (`SessionPanel.tsx:445`)
- `endTime > startTime` string compare disallows midnight-crossing sessions (`SessionPanel.tsx:448`)
- Header "Add session" button no-ops on non-Schedule tabs (`ConferenceEditor.tsx:133`)
- Focus regression on mode transitions (`SessionPanel.tsx:401`)
- `onDirtyChange` dual-effect pattern is fragile (`SessionPanel.tsx:411,416`)
- `loadRoster` dead `.order('created_at')` clause (`loadRoster.ts:22`)
- `SessionPanel.test.tsx` roster-filter test asserts the loading frame (`SessionPanel.test.tsx:49`)

## UI / UX Polish

- **Wire up dark mode toggle** — `darkMode: ['class']` + dark OKLCH tokens exist, but nothing adds the `dark` class to `<html>`. Needs `next-themes` or a hand-rolled toggle.
- **Home "Who you are" — many-role overflow** `[LOW]` — `home/page.tsx:50` renders all active roles as a single `join(' · ')` line with no truncation/wrap strategy. Works as designed today; only a concern if a member holds many roles (long run-on line on narrow screens). Decide truncation vs wrap-to-chips if it ever looks bad. *(Noted from Ali Ilyas feedback re: multiple roles, 2026-07-08.)*
- Finalize loading/error state patterns across the app
- Onboarding motion & transitions (use the `frontend-design` skill): page transitions, step 7 celebration, segmented step indicator, step 1 welcome reveal, micro-interactions
- PWA: test standalone mode on iOS Safari; consider splash screen config; revisit `IOSInstallPrompt` (animations, timing, analytics)
- `SearchableCombobox`: always show a persistent "Add custom…" option; placeholder hint
- **Rename "Ethnicity" → "Nationality" + comprehensive list (soft-suggestion combobox)** — *(Ali Ilyas feedback, 2026-07-08.)* Current field is mislabeled and Arab/South-Asian-centric (27 hardcoded entries, missing American, Bosnian, Mexican, etc.). **Decisions made:** (1) relabel the concept **"Nationality,"** (2) seed with **nationalities/demonyms only** — skip stateless/pan-ethnic self-identifiers (Kurdish, Bosniak, Amazigh, Uyghur, etc.) as too niche, (3) present as a **combobox where the list is a soft suggestion** (type-ahead + free entry allowed), (4) **keep the column `TEXT`** — do *not* convert to a Postgres enum (closed set → migration per value, fights inclusivity); a managed `nationalities` lookup table is the only worthwhile upgrade and only if admins ever need to edit the list in-app. **Cleanup owed regardless of approach:** the list is currently **duplicated verbatim** in `onboarding/step1-personal-info.tsx` and `profile/components/PersonalInfoSection.tsx` — extract to one shared constant. **Deferred on purpose:** onboarding is being reworked, so the *implementation* (which step, which component) may change — do not pre-build a spec; revisit when onboarding lands. Seed list (~190 demonyms, alphabetical) to use:
  > Afghan, Albanian, Algerian, American, Andorran, Angolan, Antiguan, Argentine, Armenian, Australian, Austrian, Azerbaijani, Bahamian, Bahraini, Bangladeshi, Barbadian, Belarusian, Belgian, Belizean, Beninese, Bhutanese, Bolivian, Bosnian, Botswanan, Brazilian, British, Bruneian, Bulgarian, Burkinabé, Burmese, Burundian, Cambodian, Cameroonian, Canadian, Cape Verdean, Central African, Chadian, Chilean, Chinese, Colombian, Comoran, Congolese, Costa Rican, Croatian, Cuban, Cypriot, Czech, Danish, Djiboutian, Dominican, Dutch, East Timorese, Ecuadorian, Egyptian, Emirati, Equatorial Guinean, Eritrean, Estonian, Ethiopian, Fijian, Filipino, Finnish, French, Gabonese, Gambian, Georgian, German, Ghanaian, Greek, Grenadian, Guatemalan, Guinean, Guinea-Bissauan, Guyanese, Haitian, Honduran, Hungarian, Icelandic, Indian, Indonesian, Iranian, Iraqi, Irish, Israeli, Italian, Ivorian, Jamaican, Japanese, Jordanian, Kazakh, Kenyan, I-Kiribati, Kosovar, Kuwaiti, Kyrgyz, Laotian, Latvian, Lebanese, Basotho, Liberian, Libyan, Liechtensteiner, Lithuanian, Luxembourgish, Macedonian, Malagasy, Malawian, Malaysian, Maldivian, Malian, Maltese, Marshallese, Mauritanian, Mauritian, Mexican, Micronesian, Moldovan, Monégasque, Mongolian, Montenegrin, Moroccan, Mozambican, Namibian, Nauruan, Nepali, New Zealander, Nicaraguan, Nigerien, Nigerian, North Korean, Norwegian, Omani, Pakistani, Palauan, Palestinian, Panamanian, Papua New Guinean, Paraguayan, Peruvian, Polish, Portuguese, Qatari, Romanian, Russian, Rwandan, Saint Lucian, Salvadoran, Samoan, San Marinese, São Toméan, Saudi, Senegalese, Serbian, Seychellois, Sierra Leonean, Singaporean, Slovak, Slovenian, Solomon Islander, Somali, South African, South Korean, South Sudanese, Spanish, Sri Lankan, Sudanese, Surinamese, Swazi, Swedish, Swiss, Syrian, Taiwanese, Tajik, Tanzanian, Thai, Togolese, Tongan, Trinidadian, Tunisian, Turkish, Turkmen, Tuvaluan, Ugandan, Ukrainian, Uruguayan, Uzbek, Vanuatuan, Venezuelan, Vietnamese, Yemeni, Zambian, Zimbabwean, Other

## New Features

- **Org Chart** — visual hierarchy explorer (separate from the directory)
  - Option A: geographic only (Region → Subregion → NN); Option B: scoped by track (Geographic / Cabinet / Cloud)
  - Handle cross-cutting roles (NS members hold multiple functional roles); navigation TBD
- **Project collaborators / members** — let a project owner add *other people* to their YM projects (beyond the single owner today), so a project shows its full team. *(Ali Ilyas feedback, 2026-07-08.)* Needs: a project↔user junction (or reuse `role_assignments` scoped to the project) + a people-picker in the project section + read-only display of collaborators on the profile/people views. Explore data model before building — decide whether this is a `role_assignments` scope or a dedicated `project_members` table.

## Deferred schema ideas (from `db-schema-proposal.md` review — very low priority)

- **`forms` table (generic form definitions)** — deferred; no consumer today. Intended for future in-app forms (registration/intake/custom questionnaires) once a feature actually needs them. **Do not** build the proposal's `question_1, question_2, …` shape (repeating-column anti-pattern); when built, use a `forms` + `form_questions` child table (or a `questions JSONB` column), following the existing `users.education` JSONB precedent. Revisit if/when session_feedback needs to generalize beyond a 1–5 rating + comment.
- **`locations` table (reusable event locations)** — deferred; `conferences.location` is free `TEXT` today and that's fine at current scale (0 conferences in prod). When built: `id`, `name`, `address`, `point_of_contact_{name,phone,email}`, timestamps, and a `conferences.location_id` FK. Pure normalization win, no data migration risk while conference tables are empty.
- **[REFACTOR — post-convention, isolated PR] Rename all primary keys `id` → `<entity>_id`.** Make PKs descriptive (`regions.id` → `region_id`, `users.id` → `user_id`, etc.) for consistency with the already-descriptive FK columns. **Do NOT do this before the July convention** and **never mix it into a schema/feature batch** — it's a repo-wide sweep, not a quick change. Blast radius (measured 2026-07-06): **543 `id` references across 74 source files**, **114 references in migrations** (PK defs, every FK constraint, all RLS policies, SECURITY DEFINER functions), plus the auth-critical `users` table (1,826 rows). Approach: one dedicated branch → rename PKs + rewrite dependent FKs/policies/functions in a single migration → regenerate `database.types.ts` → sweep all app-code `.eq('id')`/`select('id')`/`.id` refs → full CI (lint + tsc + vitest + e2e) green before merge. Must be **uniform** across all tables (half-renamed is worse than either). Note: PostgREST embeds survive (they key off FK constraints, not column names), but `id` is the Supabase default so this is swimming upstream — low functional benefit, do it only if the consistency is worth the churn. *A subagent can execute the mechanical sweep once the migration shape is decided.*
- **[CABINET CLUSTER — schema done, feature + data still deferred]** Naming + structure are now in the `00001_initial_schema.sql` baseline (2026-07-06 squash); the Cabinet *feature* (UI, rosters) and real data remain deferred. Decisions (resolved — do not relitigate):
    - **Two-table structure** — `cabinet_departments` + `cabinet_teams` stay separate tables (two-level hierarchy: department heads *and* team heads).
    - **Leadership + rosters are `role_assignments`, not columns.** Seed roles already cover it: **Cabinet Team Lead** (`scope_type=cabinet_team`, max 1), **Cabinet Team Member** (`cabinet_team`, unlimited), **Cabinet Department Head** (`cabinet_department`, max 1). "Who leads team X" / "team X roster" = role_assignments with `scope_id` = the team id. So **no** scalar head/member columns and **no `team_members` junction**.
    - **Naming applied** in the baseline + `seed.sql`: `cabinet_departments`/`cabinet_teams` tables, `cabinet_department`/`cabinet_team` scope_type values, "Cabinet Department Head" role. Geography names unchanged.
    - **[ACTION when org data available]** Get the real Cabinet department → team structure from the owner and add it to `supabase/seed.sql` alongside the geography seed, using the `cabinet_*` names. *Blocked on: owner providing the real department/team list.*

## Exploratory Spikes (research / ideation — no implementation yet)

### 2026-10-19 — Workspace account audit (#84)

- ✅ **[DONE — tooling]** Added read-only, customer-wide Directory collection plus JSON/Admin-CSV audit input. Produces private inventory/findings and an unapproved account/alias review plan; namesakes, unknown admin status and address conflicts are handled conservatively. Synthetic unit/CLI tests and TypeScript validation cover the tool. **Pending:** real Directory access/export, review with the existing issue owner, approved account-specific changes and post-change login/mail checks. No Workspace or app account was changed.

- **Employment data integration** — referral network across members' companies (LinkedIn API limits, privacy/GDPR)
- **Collective social media feed** — unified Instagram feed across NeighborNets (API restrictions, moderation)
- **User engagement & retention** — social features, gamification, community features, personal value (prayer times, masjid info), notifications

---

## Recently shipped / corrections

- **2026-12-28 page load speed** ✅ **[DONE — code, measured on a local production build against the live database; not measured on Netlify]** (branch `perf/page-load`). Median load on the local build: `/people` 800 ms → 390 ms, `/home` 500 ms → 300 ms, `/docs` `/finance` `/profile` 165 ms → 90 ms. Four changes: the People directory reads 7 columns and loads its queries together; the middleware runs the auth check and the onboarding lookup together; pages read the member's `users` row together with the auth check; Home reads the upcoming conference in one query.
  - **People, first 20 members:** the page sends the first 20 members, then the full directory in the same response. Local build: the first members show at about 390 ms (was 490 ms), the full directory at about 640 ms (was 490 ms). Search, filters and the count wait for the full directory. Not checked in a browser after the last change: the local test session was signed out.
  - **Open, owner decision:** (1) Supabase uses a shared JWT secret, so `getClaims()` calls Supabase Auth on each request. Asymmetric signing keys make that check local. (2) The RLS policies on `users`, `memberships` and `role_assignments` call `is_authenticated()` for each row (about 19 ms of 21 ms on a 1,871-row read). (3) `/people` sends all 1,871 members to the browser (620 KB, 112 KB gzip). (4) The middleware cannot see the `next-router-prefetch` header (Next.js removes it), so each link prefetch does the two middleware round trips. (5) Netlify runs the middleware as an edge function, seen in San Jose and Ashburn; the functions are in us-east-1; the database is in us-east-2.
- **2026-09-28 backlog batch: #61, #73, #64, #54, #68** ✅ **[DONE locally, not pushed]** (branch `fix/backlog-tickets` off `fix/phase-2-bugs`). Each was verified headlessly against local Docker Supabase. 418 tests pass, tsc clean.
  - **#61 onboarding stuck:** the member's video shows "Enter the app" flipping back to idle on every tap in the installed app. The CTA re-enabled as soon as `router.push` returned, before /home loaded, so each re-tap re-ran every write and restarted the navigation. Now `EnterAppButton` stays pending, success does `location.replace('/home')`, and thrown errors toast plus capture `onboarding_error`. Separate, not fixed: the iOS "Install YM App" prompt can cover this CTA in Safari.
  - **#73 check-in codes:** the client shows codes in capitals and caps them at 15 chars; the admin code field stores capitals. Migration **`00025_check_in_null_code.sql` (NOT applied to prod, needs owner approval)** fixes a hole where a `NULL` code checked the member in, and trims both sides. A 5-try lockout was built and then removed before merge (owner call, 2026-12-16): attendees can already read `check_in_code` through the API (item 9), so it would mostly have locked out people mistyping.
  - **#64 duplicate names:** amir picker namesakes show their subregion, then "NeighborNet · subregion", then email. Combobox search matches every typed word.
  - **#54 admin attendees:** the tab is split into "Attendees (N)" and "Add people" (only non-attendees).
  - **#68 live schedule:** jumps to the current block, collapses fully ended days, adds a "Today" label and an "Ended" badge, and fixes sticky day headers (the root `overflow-hidden` had disabled them).
  - **#48 login glitch:** still open. The replay (session 2026-07-10 21:45 UTC) postdates PR #43, so it's not stale. It needs the PostHog replay to diagnose.
- **2026-07-11 session check-in grace widened to 60 min** ✅ **[DONE]** — `GRACE_MINUTES` in `src/app/(app)/conferences/[conferenceId]/lib/checkInWindow.ts` bumped from 15 → 60, and the mirrored server-side `interval '15 minutes'` in `signup_for_session` / `cancel_signup` bumped alongside (baseline `00001_initial_schema.sql` updated for greenfield replay; incremental `supabase/migrations/00023_grace_60_minutes.sql` `CREATE OR REPLACE`s both functions for the live DB). No mechanic change — same removability invariant, same error surface, just a longer tail. Unit + component tests updated to the new 16:00 boundary. Remote migration still needs to be applied (`psql --single-transaction -f 00023_grace_60_minutes.sql`).
- **2026-07-11 session check-in grace period + feedback gating (issue #53)** ✅ **[DONE + VERIFIED LIVE]** — check-in now stays open for the whole session **plus a 15-min grace tail** after `end_at` (was: closed instantly at end); feedback opens at session end and only for checked-in attendees; checking in during the tail flips the sheet straight into the feedback form (same motion). State machine centralized in `lib/checkInWindow.ts` (`GRACE_MINUTES=15`, `getSessionState` → `{window, slot}`) consumed by both `SessionCard` and `SessionSheet` so they can't disagree; card chrome follows "bright while an action is wanted" (grace nudge + pending feedback stay active; dims once nothing is left to ask). **Enforcement is app-layer by explicit owner decision** (internal app, no bypass payoff; a drafted DB migration — RPC window gate + feedback RLS dependency — was deliberately dropped; the pre-existing `end_at < now()` feedback RLS gate remains). High-effort review: 6 findings, 5 fixed (incl. a sticky latch so a 60s clock tick can't unmount a half-typed code), 1 accepted (clock-skew feedback-RLS edge at `end_at`, self-correcting). **Verified end-to-end against the real app + dev DB** (Playwright, disposable magic-link user): wrong code rejected, grace check-in → same-motion feedback → rating persisted through RLS, missed session locked, live session's feedback correctly held until end; test data fully deleted after. 333 tests pass. Design doc: `docs/plans/2026-07-11-session-checkin-grace-feedback-design.md`.
- **2026-07-11 mobile overlay modals** ✅ **[DONE — code, pending visual QA + 1 data fix]** (branch `fix/mobile-overlay-modals`, design at `docs/plans/2026-07-11-mobile-overlay-modals-design.md`) — fixes issues **#59** (onboarding roles dropdown glitchy), **#51** (DOB date picker cut off), **#63** (profile project-role-type dropdown off-screen). Root cause: every affected overlay is a Radix primitive *anchored to its trigger*; on ≤393px viewports the collision math clips/scroll-locks it. Fix is a hybrid gated on the existing `useIsMobile()` (≤767px), **desktop unchanged**: `SearchableCombobox` → bottom `Sheet` on mobile (keyboard-safe, `max-h-[85dvh]`, search pinned top); `DatePicker` → centered `Dialog` on mobile (`max-w-[calc(100vw-2rem)]`, now also closes on select); new **`ResponsiveSelect`** (`src/components/responsive-select.tsx`) → centered `Dialog` option list on mobile, wired into onboarding `SelectStep` (also fixes subregion + neighbornet steps). Bonus: fixed a latent jsdom gap — `vitest.setup.ts` now stubs `window.matchMedia` so `useIsMobile()` consumers default to desktop in tests. Full gate green locally: **307 tests, tsc clean, lint 0 errors, build OK**. New component tests cover both mobile/desktop branches. **Still owed:** real-device visual QA at 329/375/393/430px — **top check: on a phone, pick a role in onboarding and confirm the next step is tappable** (review flagged a possible stuck-body if unmounting the open Radix modal on auto-advance; mechanism analysis says hard-unmount cleans up synchronously and jsdom agrees, but confirm on real mobile Safari). **Decided not to do:** #51's secondary AC to remove/fix Shaheer Ghazenfer's DOB — the correct value is unknown, so nulling or guessing it is worse than leaving it (owner call, 2026-07-11). **High-effort code review applied** (2026-07-11): fixed a11y listbox/option roles + scroll-selected-into-view on `ResponsiveSelect`, reset combobox search on dismiss, and cleared the Sheet Close-button/search overlap. Accepted as known tradeoff: 1-frame desktop flash from `useIsMobile()` (matches existing sidebar). **Deferred follow-up:** extract a shared responsive-overlay primitive to replace the branch hand-rolled 3× across ResponsiveSelect/DatePicker/SearchableCombobox — revisit once the pattern stops changing.
- **2026-07-09 login button centering + post-login lag** ✅ **[DONE + VERIFIED LIVE]** (PR #43 merged, git `ecafbec`) — intermittent off-center "Continue with Google" button (mobile + desktop): Google Identity Services bakes a fixed pixel width into its button iframe at render time; the button was rendered with no explicit `width`, so it inherited whatever the container measured at that instant, and centering leaned on fragile `[&>div]` descendant selectors assuming a GIS DOM structure GIS doesn't guarantee. Fix (`GoogleSignInButton.tsx`): render at the container's measured width (clamped to the 400px GIS max) so the iframe fills the slot, drop the descendant CSS for a plain centered flex, and re-render via `ResizeObserver` only when the integer width changes (fixes the render-before-layout race + rotation/resize). Post-login "stuck on login" lag: login page used `getUser()` (network token re-validation) before navigating → switched to `getSession()` (local read); and `GoogleSignInButton` fired `onSuccess` without `await` and cleared `isLoading` in `finally`, so "Signing in…" vanished while the redirect round-trips were still running → now awaits `onSuccess` and holds the loading state until navigation. **Verified end-to-end** against the real Google OAuth client (chrome-devtools on a local build): GIS iframe rendered with explicit `width=334`, symmetric gaps, stable across reloads, re-renders on container resize; sign-in network log showed the `/auth/v1/user` round-trip gone and a clean `/login → /home` single hop. High-effort code review applied: memoized the LoginPage callbacks (fixes a confirmed GIS re-init/flicker on parent re-render), reset `isRedirecting` on the throw path, `onSuccess` now returns whether it navigated (so the button can't be stranded on a spinner), and a no-`ResizeObserver` fallback renders the button without an explicit width. Regression tests added for both files (226 tests pass). **Live on prod** — deploy `6a5061ac` (`ready`, secret scan clean).
- **2026-07-09 Netlify secret-scan false positive** ✅ **[DONE]** (PR #44 merged, git `0c06fb7`) — deploy builds were failing secret scanning because `GOOGLE_ADMIN_EMAIL`'s value (an `@youngmuslims.com` email) appears in `supabase/seed/ymlc-2026.sql` as a conference roster row (the admin is also an attendee). Seed SQL is a DB fixture, not a deployed artifact (publish dir is `.next`), so it's a false positive. Fix: `SECRETS_SCAN_OMIT_PATHS = "supabase/**"` in `netlify.toml` — DB source excluded, app code + build output still scanned. This had silently broken the prod deploy pipeline (prod was serving an older build); resolved and confirmed with a clean production deploy.
- **2026-07-06 migration squash** — collapsed `00001`–`00019` + the stale `_run_all.sql` into a single `supabase/migrations/00001_initial_schema.sql` baseline (reconstructed from live catalog introspection) + `supabase/seed.sql` (role_types only). Folded in the **cabinet renames** (`cabinet_departments`/`cabinet_teams`, `scope_type` `cabinet_department`/`cabinet_team`, "Cabinet Department Head") and the **approved additive changes** (conferences `scope_level`/`region_id`/`subregion_id`/`point_of_contact_user_id` + hierarchy CHECK, `memberships.subregion_id` + relaxed "at most one location" CHECK, `is_expansion` on regions/subregions/neighbor_nets). Dropped a dead `set_updated_at` function. ✅ **Replay-verified + applied to remote (2026-07-06):** rebuilt the linked remote (`ym-app-dev`, PG 17.6) atomically via `psql --single-transaction` (drop public objects → baseline → seed, zero errors — proving a clean replay; a `pg_dump` backup was taken first), reset the migration ledger to the single `00001` row, and regenerated `src/types/database.types.ts` (`bunx tsc --noEmit` clean). ⚠️ **Remote data was wiped** (was 1826 users / 20 role_types / 6 conferences → now only the 20 role_types seed) — **re-run the Google Workspace sync to repopulate users** before testing the directory. And **rotate the DB password + Personal Access Token** (both were exposed in the working session).
- **2026-06 prod migration drop** — `00015` (conferences polish; **prod had been silently missing it**), `00016` (privilege-escalation fix), `00017` (email-casing fix) applied to prod via `supabase db push` and **verified live**. Remote ledger now at `00017`. PRs #22–#25 merged to `main`. Pre-apply backups at `/tmp/ym_prod_public_backup.sql` + `/tmp/ym_emails_pre_normalize.csv`.
- ⚠️ **Operational follow-up: rotate the Supabase DB password + Personal Access Token** (exposed during the migration session). Note: resetting the DB password means re-linking the CLI.
- Resolved: local jsdom CJS load error — the `lru-cache` override in `package.json` fixed it; the full vitest suite runs clean locally.
- **CI already runs the full gate** — lint + tsc + `bun audit` + `vitest --coverage` + `next build` + Playwright e2e (`ci.yml`). The remaining gap is making it *blocking* (P1 #20), not adding steps.
- 4 silent-data-loss holes in the admin schedule editor; color-coded role badge variants (PR #21); iOS Safari install banner (`IOSInstallPrompt`)
