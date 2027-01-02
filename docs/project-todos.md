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

## Fundraising integration (feature/fundraising)

- Added the desktop Fundraising link below Finance and a Finance-row link on phones; preserved the four-item mobile bar. The standalone campaign preserves the organizer's supplied scoreboard HTML and now adds the approved daily recap dialog. No additional dare features or changes to the original Apps Script files.
- The server-side Apps Script bridge supports read-only summary and daily recap actions and an explicit public-view option. Demo is development-only and uses the original synthetic data.
- Seven focused Node checks passed, including exact supplied HTML equivalence apart from transport/whitespace, Apps Script parsing, anonymous event contract, rejected writes and safe redirect handling. Full Next.js build, Vitest and visual preview remain pending; no live Apps Script requests were made.
- Daily recap added with the full dated ledger, current NN/SR mapping, rank changes and daily per-browser dismissal, separate read-only endpoint, and responsive desktop/mobile dialog. Missing historical dates produce an explicit warning. Eight focused native Node checks passed (mocked ledger, API and DOM, including next-day reopening and retry); added Vitest cases and Playwright tests at 375, 393, 430 and 1280 px. Full dependency installation, Vitest, Next.js build and real browser rendering still pending. No live data requests or writes.
- Pending: maintainers review, install and verify the updated Apps Script API adapter against the deployed viewer, set server-only secrets, and verify the full signed-in and public-view flows in an isolated deploy preview. See `docs/integrations/fundraising/README.md`.

- ✅ **[DONE]** Member-specific SR leaderboard implementation: replaced payment channels with the member's actual SR, all active/Settings-assigned NNs, all credited regional receipts, current NN highlighting, and national NN/SR rankings retained. 25 focused fundraising tests passed (Apps Script mock ledger, server placement, per-viewer cache isolation, no channel data, and interactive DOM demo). Added responsive Playwright assertions for 375, 393, 430 and 1280 px; real browser execution and full signed-in preview remain pending because browser/Next.js dependencies were unavailable locally. Full Vitest: 515 tests passed, 18 suites could not load missing dependencies; full lint/type-check were blocked by the incomplete dependency installation. The production database and Apps Script deployment were not touched.
- Pending regional rollout: redeploy the updated read-only `PublicDashboardApi.gs`, verify matching geography names and active memberships for multiple SRs in an isolated preview, and review the mobile/desktop render before merge.

- ✅ **[DONE]** Share snapshot: client-side branded PNG of the last confirmed total, goal, national rankings and personalized regional standings, fixed while the preview is open. Native file sharing when supported and PNG download fallback; no backend or Apps Script changes. All 28 focused fundraising tests passed, including mock native file share, export during a concurrent donation, and failed-image retry. Added Playwright coverage at phone, tablet and desktop widths; physical-device share sheets and full browser layout verification remain pending.

- ✅ **[DONE]** Nizam isolated staging foundation: signed-event verifier boundary, deny-by-default exact webhook POST route, campaign allowlist, sanitized transport to a separate Apps Script inbox, and idempotent event staging. Nizam UI confirms settled/refund transaction events and signed webhooks; Custom API is Planned. 36 focused fundraising tests passed (8 new tests using synthetic verified events and mock Sheets, not a real Nizam payload). No campaigns, webhooks, production database or live ledger modifications.
- Pending Nizam activation: obtain Nizam's official signature header/algorithm, signed bytes, signing secret encoding, event timestamp/replay requirements, transaction/refund payload and units. Implement & verify that adapter (route currently fails closed), deploy isolated inbox and HTTPS preview, authorize only designated campaign IDs and test a vendor delivery without real money. After NN campaigns exist, configure mapping and implement approved transaction/refund reconciliation before promoting any ledger entries. See fundraising integration README.
- Nizam optional diagnostic: standalone schema-only Apps Script probe prepared; deploy isolated and verify a test delivery, then remove it. No signature bypass in the live path; no ledger or campaign changes.
- Organizer changed probe placement to the existing Apps Script project: added private schema-only helper and exact-path dispatch without changing existing API logic; new test deployment from the same project pending, original deployment untouched.
- Nizam diagnostic deployment and vendor fixture discovery: ✅ **[DONE]** Same-project private probe and owner-only guards verified by actual editor smoke test; version 4 test deployment created, Nizam webhook registered, vendor synthetic successful/refund fixtures examined. Both HTTP deliveries returned 401; Nizam webhook paused. Live ledger unchanged. Pending: resolve transport, confirm official signer/amount/refund contracts, map line-level campaign IDs to NNs, verify signed end-to-end staging, and separately coordinate guarded dashboard version rollout.

- ✅ **[DONE]** Same-project Nizam schema probe transport fixed: version 5 test deployment returned HTTP 200 for the synthetic transaction success and refund tests; two matching schema-only captures confirmed in private Script Properties. The webhook remains paused and production verification remains disabled/fail-closed. Live dashboard deployments, donations, and campaigns were not changed.
- ✅ **[DONE]** Set existing Google Apps Script project timezone to America/New_York; use the same zone for YM app daily recap, sync timestamp and share snapshot. Frontend changes need deployment via the feature branch after review.

- ✅ **[DONE]** Actual existing Apps Script read API expanded and version 6 published on the former test deployment: owner editor smoke test verified summary, all-region standings, recap, invalid credential rejection; random read API secret created in private Script Properties. Original web app versions, dare switch and donations preserved. Probe key revoked, Nizam webhook still paused. Hosted YM app server secrets and end-to-end authenticated preview still pending.
- ✅ **[DONE]** Same-project canonical line importer prepared in repository (not installed or enabled in live Google project): stable operation IDs, exact campaign-to-NN-to-SR mapping, post-cutover principal balance, independent refund deltas, out-of-order events, deterministic source ID and journal-first retry. Tested 46 focused fundraising tests across 8 suites, including interrupted writes and wrong/disabled credentials. Full lint is blocked by missing Next.js package in local dependencies. Vendor verifier remains null; no financial writes were enabled.
- Pending: vendor confirmation of signature and amount/refund semantics, real campaign ID mapping, secure YM app environment setup and approved cutover; install the prepared source then test verified signed requests and full projection before live activation. GitHub device authentication is also required to push local changes and open PR.

### Direct Nizam → YM App fundraising (2027-01-02)

- ✅ **[DONE]** Replaced the Google Apps Script fundraising runtime and inbox with a direct, server-only Supabase ledger and summary/recap RPCs; removed obsolete Google integration code from this feature branch (the existing external deployment was not modified).
- ✅ **[DONE]** Verified the existing `neighbor_nets`, `subregions`, and `memberships` schema; the campaign maps to a stable NN UUID and derives its SR through the existing relationship. Personalized regional rankings match UUIDs, not labels. Existing scoreboard design, donation animation, Eastern Time daily recap and share snapshot remain.
- ✅ **[DONE]** Prepared incremental migration `00034_fundraising.sql` with private ledger tables, atomic line reconciliation, retry deduplication, refund accounting and historical net standings. Regenerated the four new table type entries from the disposable database catalog. Replayed all existing migrations and executed the new regression SQL successfully on an isolated embedded PostgreSQL engine; no production writes.
- ✅ **[DONE]** Prepared an expiring, token-gated, synthetic-only Nizam signature diagnostic endpoint, with no ledger dependency. Its response lists candidate signature matches without exposing signatures, payloads or secrets.
- **Pending rollout:** verify Nizam's actual signed synthetic request, financial amount units/principal and refund identity rules on an isolated HTTPS host; implement the exact authenticated production adapter; map the actual NN campaign IDs when created; choose and reconcile drive goal, dates and any existing receipts; get maintainer approval, migrate and activate the direct connection. The real receiver deliberately remains fail-closed. No live webhook or existing Google deployment was changed.

### Nizam rollout follow-up (2027-01-02)

- ✅ **[DONE]** Checked the authenticated Nizam organization: six existing general/annual/draft campaigns, no individual NN campaigns. Live YM roster has 118 active NNs in 22 subregions. Organizer explicitly chose to wait for the team's campaigns rather than create or publish them.
- ✅ **[DONE]** Confirmed the actual synthetic succeeded/refunded request shapes in Nizam's delivery UI, including `data.refund.lines[].order_line_id`, individual refund IDs and gross/covered fee fields. Added a candidate parser and tests; no live verifier or financial ledger writes. The probe now reports candidate parse status/line count, without disclosing raw payload or donor data. Actual signed-byte verification and amount/refund semantics remain pending.
- ✅ **[DONE]** Prepared a dry-run-first, owner-operated one-to-one mapping generator against the existing NN UUIDs; disposable database tests verify roster coverage, no-remap checks, rollback, idempotent insert and synthetic/injection rejection. Await the actual campaign IDs and inactive drive configuration.
- Existing PR **#169** belongs to the organizer's fork and requires maintainer review; organizer requested PR review. Need approved isolated Netlify HTTPS preview with temporary synthetic probe settings (no production DB connectivity) to receive Nizam's signed tests, verify financial semantics, and prepare the final activation. Production migration ledger still ends at `00033`; **no production migration or activation performed**. Keep existing paused test webhook and existing Apps Script dashboard unchanged until the new integration is ready.

### Approved fundraising scoreboard styling (2027-01-02)

- ✅ **[DONE]** Applied the organizer-approved game-style dashboard stylesheet to the standalone fundraising document: neutral navy background, metallic podiums, Figtree interface text, embedded Boldonse for large figures, responsive score sizing, and matching snapshot typography. Retained live summary/recap requests, server-selected demo mode, refund-aware rankings, Eastern Time dates and automatic once-daily recap.
- Verification: 32 focused fundraising tests passed, including the live API mock, hidden simulation controls, refund-only recap, first-place change and font-measurement failure fallback. Full Vitest ran 524 passing tests; 18 unrelated suites could not load because local dependencies are incomplete. Full lint/type-check remain blocked by missing Next.js and other dependencies. Responsive Playwright assertions at 375, 393, 430 and 1280 px are ready for an isolated preview; Chromium/Next.js are unavailable locally, so actual browser layout verification is pending. No database, webhook, ingestion or production deployment changes.

### Fundraising PR #169 reviewer follow-up (2027-01-02)

- ✅ **[DONE]** Added Back to YM navigation, a single accessible percentage ring, local-only Debug disclosure, and the original shared YMWordmark SVG geometry in both React/standalone branding and high-resolution canvas snapshots.
- ✅ **[DONE]** Enforced YM sign-in at middleware and all viewer/read API boundaries; removed the public-access setting. The strictly local development demo stays isolated. Disabled/unconfigured drives display NOT LIVE, without invented figures.
- ✅ **[DONE]** Kept NN/SR UUID identity through member-specific response and row rendering; tested same-name NNs/SRs, changing rank, two member placements, SR-only and unassigned viewers, and no cross-SR shared-cache leakage. Mapping dry runs now show the full campaign-to-NN-to-SR UUID reconciliation report.
- ✅ **[DONE]** Replaced the long setup sequence with a human-readable Ramadan launch/readiness and incident-response guide, plus separate technical setup reference. Proposed sign-off owners must be confirmed; a missing active NN campaign blocks activation, whereas an already-mapped later-opening campaign does not.
- Verification: all 42 focused fundraising tests passed; broader Vitest reported 534 passing tests and 18 suites blocked by missing dependencies (including Next.js). Type-check blocked by the same incomplete environment; no fundraising-specific type errors surfaced outside missing Next middleware types. Nine responsive browser checks are discoverable but still require a working browser/Next installation. Expanded SQL regression assertions for exact NN/SR/national attribution after donation and refunds; rerun these with the migration on an isolated PostgreSQL database (no database engine available in this workspace).
- **Still pending:** maintainer CI/isolated preview, actual verified Nizam signed delivery and provider test transactions/refunds, 118 expected campaign mappings (confirm actual roster), approved historical replay/import if needed, reconciliation and go-live approval. No production migration, deployment or webhook change; real verifier remains disabled.
