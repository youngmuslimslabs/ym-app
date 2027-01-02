# YM App: Roadmap

This file lists what is left. It is not a change log: `git log` and the merged pull requests hold the history.
The version before this clean-up (298 lines, with the full detail of each closed item) is in git history before 2026-12-28.

Last full check against `main`: **2026-12-28**, at commit `6ae0fec`. Each open item below says how it was checked.

## Decisions that are made (do not reopen)

- Access is `@youngmuslims.com` only. No alumni or outside login.
- The `legal-lol` page stays as a joke page. There are no real legal pages.
- PostHog is the tool for errors and analytics. No Sentry.
- Members can see each other's phone, emails, nationality and date of birth.
- Light theme only. No dark mode.
- The app is for brothers only for now.
- One environment: `main` is production on Netlify (`app.youngmuslims.com`). A merge deploys. Migrations go to the one Supabase project, after a backup.
- Do not deploy to `main` during a conference weekend (the service worker swaps the code in open tabs).
- "Copy emails" on People stays.
- Design rules: `CLAUDE.md`, `docs/technical/brand-tokens.md`, and the `/design` page.

## How data gets in

1. **Users:** the Google Workspace sync and the first login.
2. **Roles and memberships:** each member picks them in onboarding. Verified roles come with #123.
3. **Geography:** seed data that the owner maintains (4 regions, 22 subregions, 118 NeighborNets).

---

## Open now

### Security and data (do these first)

| # | Item | State on 2026-12-28 |
|---|---|---|
| S1 | Keep session codes private. | 00030 adds the admin function. Deploy the editor before 00031 restricts column reads. Tested locally. Pending review and coordinated rollout. |
| S2 | **Apply migration `00026_security_audit_guards.sql`** (#82): only linked members read the directory, a member cannot rebind their own login, a holder cannot delete or retag a system role, no anonymous RPC calls. | Written, **not applied**. Check the target with `supabase/checks/directory-release.sql` before release. Needs the owner's approval and a backup. This also closes the old item "role_assignments DELETE policy". |
| S3 | Confirm which migrations are applied to production (`00002`, `00003`, `00021` to `00025`). PR #122 records `00002` as applied. | Not checked against the database. |
| S3a | Old profile tabs can delete newer entries after deployment. | 00032 rejects legacy profile requests. Coordinate with the versioned profile client in PR #158. Pending rollout. |
| S4 | Rotate the Supabase database password and personal access token (exposed in an old session). | Not checked. Owner task. |
| S5 | Rehearse one restore from a backup, end to end, and write it down. | Daily backups exist (Pro plan). No restore rehearsal is recorded. |
| S6 | Audit table for destructive admin actions (remove attendee, role grant and revoke, go live). | Open. No audit table in the migrations. |
| S7 | CSP still allows `'unsafe-inline'` and `'unsafe-eval'`. A nonce middleware removes them. | Open. The other security headers are in `netlify.toml`. |
| S8 | Check-ins and ratings need database enforcement. | Migration 00029 tested locally with synthetic accounts. Pending review and application. |
| S9 | Fix all 12 high-severity dependency findings. | ✅ **[DONE]** PR #168 includes `ws` 8.23.4 and `js-yaml` 4.3.3. On 2027-01-02, the frozen install passed and Bun 1.2.21 reported zero high or critical findings. |
| S10 | Review the eight moderate findings in minimatch, glob, postcss-selector-parser, qs and semver and the one low finding in glob. | Open. All nine also affected `main` on 2027-01-02. |

### Redesign (the plan lives with the owner; this is the part that is left)

| # | Item | State |
|---|---|---|
| R1 | **Role work**: waiting and verified labels, highest verified role first on People and the person page, the role request screens, onboarding step 3. | Blocked on #123 (verified roles). |
| R2 | **Test on real phones**, signed in, as a member and as an admin. A real sign-up, check-in, leave with Undo and a rating on a test conference. | Not done. Checks so far: Chrome at phone width, read only, and one Codex review with a fake sign-in. |
| R3 | Motion and tooltip pass. | Not started. |
| R3a | Protect sign-ups when another tab changes a conflict. | 00033 compares the exact confirmation and preserves checked-in bookings. Tested locally. Pending release. |
| R4 | `ScheduleContent` (sign-up, leave, Undo, result state) has no test file of its own. | Open. |
| R5 | Member location after onboarding: `/profile` has no subregion or NeighborNet field, so a wrong pick needs a database edit. | Open. Checked: the profile page holds the ids only as form state. |
| R6 | Home: "Finish your profile, n of 4 parts", and the NeighborNet member count and meeting time. | Left out of #151. The first costs four queries for each load. The database has no meeting time. |
| R7 | Tablet width (768): the phone layout stretches. Proposal: limit the content to about 640 px. | Deferred by the owner. |
| R7a | Failed conference reads must stop actions and offer a retry. | Added read guards and paged counts. Local Chrome verified retry at phone and desktop widths with synthetic responses. |
| R8 | Speed decisions: asymmetric JWT signing keys, the per-row check in the RLS policies, server-side People search, the Netlify region. | Owner decisions after #148. |
| R9 | People still loads the full directory (in two parts). Server-side search and pages are not built. | Partly done in #148: only the needed columns, first 20 members first. |
| R10 | A stale profile tab could delete newer projects or roles. | Fix on feature/profile-stale-saves. Check row versions and save only changed rows. Refresh old tabs after deployment. |

### Tests and tooling

| # | Item | State |
|---|---|---|
| T1 | Signed-in E2E tests. `e2e/auth.spec.ts:61` and `e2e/onboarding.spec.ts:29` are still skipped. Needs a test database and a seeded test member. | Open. Each merge ships with no signed-in browser test. |
| T2 | Unit tests for the onboarding write paths (`saveStep*`, `completeOnboarding`). | Open. No test file found. |
| T3 | Coverage floor is 3% in `vitest.config.mts`. Raise it as tests land. | Open. |
| T4 | Root `README.md`: setup, environment variables, how to contribute. | Open. The file does not exist. |
| T5 | Service worker: `skipWaiting()` and `clients.claim()` swap the code in open tabs. Add a "new version, reload" message. | Open. Checked in `public/sw.js`. |
| T6 | Avatar photos from Google expire. Copy them to storage at sync time. | Open. The initials fallback is done (#129). |
| T7 | PostHog: build the onboarding funnel dashboard (a task in the PostHog UI). | Not checked. |
| T7a | Directory searches and member URLs in analytics. | Browser filtering shipped. Masked replay, server log delivery and source map updates on feature/private-replay. Verify production ingestion after deployment. The data owner still needs to check historical PostHog retention. |
| T8 | Bundle size check in CI. | Open. |

### Admin schedule editor (small, from the old audit; not checked again after the rebuild in #143)

- `composeTzIso` writes the wrong instant in the spring DST hour.
- `pendingSavedId` can override a deliberate navigation between save and refresh.
- The dirty flag stays true after a save until refresh.
- A session that crosses midnight: check that `endsNextDay` covers it.
- "Add session" in the header does nothing on tabs other than Schedule.

### Open pull requests and issues

- PRs: #123 verified roles (waits for its author), #106 previews, encrypted backups and role imports, #122 a docs note.
- Issues to triage against the redesign, because several are likely done: #56 (Home schedule link too small), #48 (login button glitch), #52 (nationality label), #58 ("Other" for a NeighborNet), #79, #78.
- Still real: #82 security audit (S1, S2), #81 preview builds, #60 database snapshots in CI, #83 role data from the coordinators, #84 account audit, #75 NeighborNet map.

---

## Closed in this check (were open in the old file)

- Branded 404: done in #151 (`src/app/not-found.tsx`).
- Security headers: in `netlify.toml`.
- Branch rule on `main`: the ruleset "main: maintainers must approve" is active.
- PWA manifest: theme colour is Royal, the missing screenshots block is gone. CI pins Node 20.
- Roster drops walk-ins: fixed, walk-ins are listed. Room overlap false warnings: fixed, times compare as numbers.
- Profile fields save on Tab and blur. An end date before the start date is blocked. Nationality has the full list.
- Phone layout of the admin schedule (#130) and the Finance form (collapsed, #140).
- Non-admins land on `/no-access`. A person page has separate not-found and failed-load states. People has filters on a phone.
- Onboarding is two steps (#119, #140). The 7-step smoke test no longer applies.
- Dark mode toggle: dropped. Bulk email copy: kept.

## Later (not planned)

- Org chart. Project collaborators. NeighborNet map (#75).
- Cabinet departments and teams: the schema exists, the feature and the real data do not.
- Schema ideas: a `forms` table, a `locations` table, primary keys named `<entity>_id`.
- Research only: employment network, shared social feed, engagement features.
