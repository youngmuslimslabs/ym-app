# Does the YM app need a backend?

Date: 2026-12-26. This compares the current approach with a real backend, for the YM app and for Hisaab.

The evidence comes from two read-only code audits. See `2026-12-26-hisaab-ym-audit-notes.md` in the same folder for the findings and for which ones were confirmed. "The port estimate" below refers to that file.

"Functions" means the current approach: a frontend, a database, and short serverless functions. A "real backend" means one server process that we host, such as a small TypeScript service on Fly, Render, or Railway.

## Short answer

Stay on functions for now. Netlify functions and Supabase Edge Functions are the same type of thing. The problem with Hisaab is not that it uses functions. The problem is that it has no database below them.

## What we give up with functions

| Cost of the current approach | Evidence | Fixed by a backend? |
|---|---|---|
| No transactions in Hisaab | Two requests at the same time can overwrite each other or pass a limit check | No. Postgres fixes it. |
| Partial saves in YM | `saveProfile` sends separate requests from the browser | No. One Postgres function or server action fixes it. |
| Rules in more than one place | The 60-minute grace period is in TypeScript and in two SQL functions | Partly |
| Logic that is hard to test | YM coverage gate is 3%. Hisaab has one test file. | Partly |
| Long jobs | Hisaab uses starter and background function pairs with locks | Yes |
| Queues and retries | A weekly email that fails is not sent again | Yes |
| Shared middleware | The same `rateLimit` function is in 7 files | Yes |
| No safe staging | One Supabase project serves all. Hisaab staging writes to live stores. | No |

Three of the four items that only a backend fixes are Hisaab problems. YM has none of them today.

## What we keep with functions

- No server to host, patch, or monitor.
- Cost stays low when traffic is low.
- Short handlers, short cron jobs, and webhooks work well in this model.
- Database-side logic can be correct and simple. The YM session sign-up uses a row lock and one transaction.

## What a real backend adds

- Long-running jobs with no time limit.
- Queues, retries, and ordered jobs in one process.
- One place for middleware: auth, rate limits, validation, errors.
- Business rules in TypeScript that are easy to test.
- Persistent connections, if we need them.

## What a real backend costs

- Hosting, deploys, monitoring, and on-call work for a small team.
- One more system that can fail.
- It still needs a database below it, so the database work comes first.
- It does not fix the staging gap, manual migrations, or the auth decisions in Hisaab.

## The paths that were compared

1. **Supabase only.** Move the Hisaab functions to Supabase Edge Functions. One platform, one set of secrets, one deploy. This is a data and auth redesign, not a syntax port (see the port estimate below).
2. **Keep both.** Hisaab stays on Netlify functions and YM stays on Next.js and Supabase. No cost now, but two serverless systems and two auth paths.
3. **A real backend.** Only when a trigger below occurs.
4. **Cheaper middle path.** Keep the Hisaab functions on Netlify and move only the data to Supabase Postgres. This removes most integrity problems without a runtime port.

## When a backend becomes worth it

- A job runs longer than the function time limit.
- Queues and retries are needed (for example, mass email).
- Many third-party webhooks need ordering.
- Rules in RLS and triggers become too hard to test.

## Rules that keep a later move cheap

- Put business logic in plain TypeScript modules and keep the function handlers thin. A later move to a server is then mostly a copy.
- Put money logic in Postgres functions that run inside transactions. Do not calculate balances in the client.
- Use RLS for access control only, not for business rules.
- Use Supabase Cron and Queues for background work.

## Recommended sequence

1. Create a separate Supabase staging project.
2. Move the YM multi-step saves into Postgres functions or server actions.
3. Move the Hisaab data to Postgres and keep its functions on Netlify.
4. Add a backend only when long jobs or queues block real work.
