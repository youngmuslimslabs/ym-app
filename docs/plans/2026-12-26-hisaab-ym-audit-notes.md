# Hisaab and YM app: audit notes

Date: 2026-12-26. Source: two read-only code audits by sub agents. Nothing was run, and no live system was checked.

Items marked **(confirmed)** were checked in the source by hand. All other items come from the audit reports and are not confirmed.

Related files:
- Proposal for Shaheer: `2026-12-26-hisaab-into-ym-proposal.md` (same folder)
- Proposal page: https://claude.ai/artifact/KDhMwARhBH45PhVKJ9ByWt

## Decisions and direction

- Do not add a dedicated backend now. The main problems come from a missing database (Hisaab) and a missing staging environment (both). A backend fixes neither.
- Long term, Hisaab becomes part of the YM app.
- Proposed route: single sign-on link first, then rebuild screen by screen, with the data move to Supabase in parallel.
- Priority: get something to users soon. Feedback matters most.
- Assumption to validate with Shaheer: all of Hisaab sits behind a `@youngmuslims.com` account.
- The Hisaab concerns below are logged only. No fix was requested.

## Functions compared with a real backend

See `2026-12-26-ym-backend-decision.md` in the same folder. Short answer: no backend for now.

## YM app: what the code shows

Repo: `ym-app`, branch `pr-125` at the time of the audit.

- **(confirmed)** No Supabase Edge Functions. Server code is Next.js on Netlify: `src/middleware.ts`, `src/app/auth/actions.ts`, and three route handlers.
- Most write logic is in the browser and in Postgres functions, triggers, and RLS.
- No cron, queue, webhook receiver, or app-sent email. The Google Workspace sync is a manual button.
- One Supabase project (`ym-app-dev`) serves production, local dev, and probably deploy previews.
- Migrations are applied by hand. No workflow deploys them.

### YM app concerns

| Concern | Where |
|---|---|
| Profile save is several separate requests with no transaction. A failure in the middle leaves a partial save. | `src/app/profile/services/profileService.ts` |
| The browser sets `profile_completed_at` itself. No database guard was found. | `src/lib/supabase/queries/profile.ts` |
| Attendees can read each session's check-in code through the API. The check-in RPC checks only the code. Check-ins can be forged. Recorded as an accepted limit. | `00025` migration, `docs/platform/security-audit-2026-10-19.md` |
| Migration `00026` (security guards) is marked as not applied to production. | `docs/project-todos.md` |
| The 60-minute grace period is in TypeScript and in two SQL functions. | `checkInWindow.ts`, `00023` migration |
| Counts on admin and conference pages do not page past the 1,000-row API limit. | `ADMIN/data.ts`, `CONF/data.ts` |
| Coverage gate is 3%. All signed-in end-to-end tests are skipped, because there is no test Supabase project. | `vitest.config.mts`, `e2e/` |
| The role-approval branch adds about 960 lines of workflow logic in PL/pgSQL. | `origin/feature/role-permissions` |

### YM app: works well as it is

- Session sign-up in SQL, with a row lock and one transaction.
- Google sync: idempotent, locked, and logged.
- Server-rendered reads with RLS, and server-side admin gates.
- CI replays all migrations and runs the security SQL tests.

## Hisaab: what the code shows

Repo: `hisaab-finance`.

- **(confirmed)** 55 Netlify functions. The audit counts 42 HTTP, 10 scheduled, and 3 background.
- No SQL database. All data is JSON and files in Netlify Blobs.
- Auth is custom: emailed 6-digit codes and HMAC-signed cookies.
- Frontend is static HTML and plain JS. No framework, no TypeScript, no CI.
- Deploys are manual. The README says the live site has features that are not in the repo.
- Hisaab is mostly a layer over Jotform (requests) and QuickBooks (balances). It is not a ledger.
- Cron is already in use: 10 scheduled functions. Long jobs use a starter function plus a background function, because scheduled functions stop at 30 seconds.

### Hisaab urgent concern (logged, not fixed)

- **(confirmed)** Budgets are fixed to 2026 (`BUDGET_2026`), but the spend query uses the current year. From 2027-01-01, balances compare 2027 spend with 2026 budgets. `netlify/lib/balances.mjs:29`, `:103`

Security findings for Hisaab are not in this file. They go to the Hisaab builder directly.

### Hisaab other concerns

| Concern | Where |
|---|---|
| No transactions and no conditional writes. Two requests at the same time can overwrite each other or pass a limit check. | `netlify/lib/invoices.mjs`, `netlify/functions/grants-api.mjs` |
| All Ramadan data for all NNs is one JSON document that is fully rewritten. Edits at the same time can be lost. | `netlify/lib/ramadan.mjs` |
| The browser sums reimbursement items and posts totals to Jotform. No Hisaab server checks the amount. | `site/request/native/index.html` |
| Staging shares the Blob stores with live. Deposits and cases have no staging prefix, so a staging deposit lands in live data and emails Finance. | `netlify/functions/deposits-api.mjs`, `netlify/lib/cases.mjs` |
| A weekly email that fails is logged but not sent again. A crash in the send loop can cause duplicates. | `netlify/lib/nn-emails.mjs` |
| Some emails are sent without `await` after a write. They can be lost. | `grants-api`, `deposits-api`, `mfa-api`, `audit-page` |
| The same `rateLimit` function is copied into 7 files. | several functions |
| One test file. 10 of 22 tests are marked as known failures. | `tests/money.test.mjs` |
| Backups and the uptime check run on the same Netlify account that they protect. | `docs/hisaab-architecture.html` |

### Hisaab: done well

- Twilio signature checks.
- AES-GCM encryption of QuickBooks tokens.
- OAuth state check, file type and size limits, honeypots.
- An audit log on every function.

## Port estimate (Hisaab to Supabase)

This is the sub agent's judgment, not a measurement.

- Difficulty: 20 trivial, 27 moderate, 8 hard.
- Effort: 55 to 75 person-days for one developer without AI help.
- Hard ones: the Ramadan, cases, access, SMS, and sign-in functions, and the three background jobs.
- Main blockers, in sequence: Blobs to a Postgres schema; custom sessions to Supabase Auth and RLS; HTML pages and same-origin cookies; long jobs; repo and live site not the same.
- Cheaper path: keep the functions on Netlify and move only the data to Supabase Postgres.

## Other things learned

- Cron needs no backend. Netlify has Scheduled Functions. Supabase has `pg_cron`, which can also call an Edge Function through `pg_net`. Each has a run-time limit that was not checked in the docs.
- An iframe from a different site loses its cookies in Safari and Firefox. Hisaab would need a `youngmuslims.com` subdomain first.
- A proxy of Hisaab below the YM app domain was dropped. Both apps use `/api/*`.
- Before finance data goes into Supabase, create a separate staging project. This matters more than a backend.

## Open questions for Shaheer

1. Does a person without a YM account ever submit a request, a deposit, or a grant?
2. Which live features are not in the repo yet?
3. Any other thoughts or ideas?
