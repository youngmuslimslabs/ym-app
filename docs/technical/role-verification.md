# Role verification and approval

A role in the YM app is a **claim that a person confirms**, not something a member can simply give themselves. This page explains what changed, how it works, and how to test it. The manual checklist is in [docs/qa/roles-test-plan.md](../qa/roles-test-plan.md).

Status: built and tested on a local database. Not merged, and not applied to production.

## Why

Members used to pick their own roles during onboarding and on their profile, and nothing checked them. An audit found four people claiming National Coordinator, up to three coordinators in one NeighborNet, and roles with no place attached. On 2026-12-21 all 300 organization roles were deleted from production (backup schema `audit_backup_20261221`). Roles will be filled again from a verified source.

Finance and other gated features are coming, and they need roles that can be trusted. So every role is now **pending** until a person with authority over it approves it.

## What changed for each kind of user

| Who | What they see |
|---|---|
| **A member with no role** | After sign-in they are sent to **Choose your role**. They pick a role, and a place if the role needs one, and send the request. It is saved as pending. |
| **A member with a role waiting** | Nothing extra. Their profile shows the role as **Awaiting approval**. Nobody is asked again. |
| **A member whose role was declined** | Treated as having no role, so they are asked again. The profile shows **Not approved**. |
| **A member with no position** | The page has "I don't hold a role right now". It skips the prompt for the current browser session only, and it comes back at the next sign-in. |
| **An approver** (RC, SRC, NNC, Dept Head, Team Lead, Cloud Rep, Cloud Coordinator) | An **Approvals → Role requests** page lists the requests they may decide. The sidebar shows a count. |
| **A super user** (Role Admin) | **Admin → Roles**: every pending request, plus **Assign role**. They can pick a person from the directory or **enter an email**, which works even for someone who has never signed in. Super users are never asked to choose a role. |

## Who approves what

Super users can verify or assign any role. Everyone else is approved by the level above them.

| Claimed role | Approved by | The place must be inside the approver's own area |
|---|---|---|
| National Coordinator, NS Secretary General, Council Coordinator, Cabinet Chair, Cabinet Secretary General, National Cloud Rep, NS Member | Super users only | National |
| Regional Coordinator | Super users only | Region |
| Sub-Regional Coordinator, Sub-Regional Secretary General, Regional Special Projects | Regional Coordinator | Their region |
| NeighborNet Coordinator | Sub-Regional Coordinator | Their subregion |
| Core Team Member | NeighborNet Coordinator | Their NeighborNet |
| Cabinet Department Head, Regional Cloud Rep | Super users only | Department, region |
| Cabinet Team Lead | Department Head | Their department |
| Cabinet Team Member | Team Lead (or the Department Head) | Their team |
| Cloud Coordinator | Regional Cloud Rep | Their region |
| Cloud Member | Cloud Coordinator | Their subregion |
| Event Admin, Role Admin | Super users only | None |

Rules that always apply:

- Nobody approves their own role. A super user's own role needs the other super user.
- The approver must hold a **verified**, current role of the right type, and the place must sit inside that role's area.
- Where a role allows one holder per place (one NNC per NeighborNet), a second approval is refused with "already filled". Two approvers clicking at once cannot both succeed.
- A claim that cannot be routed (for example a member with no NeighborNet) goes to the super users.
- A verified role goes back to pending if the member reactivates it, extends its term, changes its type or place, or moves to a NeighborNet or subregion outside the role's place.

## How a request works

1. The member picks a role on **Choose your role**. For a role tied to a place (NeighborNet, subregion, region, department, team) a second field asks where. It starts as the member's own area, and the request cannot be sent without it.
2. The page shows who will review it, then saves the role as **pending**. The database forces pending whatever the browser sends.
3. The approver sees a card with the person, the role, the place and when it was requested. They can **Approve**, **Change** (a different role or place, limited to what they may approve) or **Decline** (a reason is required, and the member sees "Not approved").
4. Approval and decline send the original `request_version` from the inbox. The database locks the assignment and checks the version, including the membership-derived place. A changed or already decided request refreshes the inbox.
5. Every decision is written to an audit log with who acted, what changed and why.

There are no emails or other notifications yet. Approvers see a count in the sidebar, and members see the status on their profile. Email through the Gmail API is planned.

## Assigning a role by email

For someone who hasn't signed in or requested anything, a super user opens **Admin → Roles → Assign role → By email**, types the address, picks the role (and place), and assigns it. The role is verified immediately.

- Only `@youngmuslims.com` addresses are accepted, and only super users can do this, because it can create a profile.
- If the person already has a profile (the Workspace sync creates them), the role is attached to it. Capitals and extra spaces in the email don't matter.
- If they have no profile at all, an empty one is created with just the email. When they first sign in with Google, the app links their login to that profile by email and fills in their name. The role is already there, so they aren't asked to choose one.
- If the assignment is refused (the role is already filled, or a place is missing), no empty profile is left behind.
- Assigning a role that is already held by someone else asks first and can replace the holder, the same as the directory option.

## The pieces

**Database** (`supabase/migrations/`, with rollbacks in `supabase/rollbacks/`)

- `00027_role_permissions_foundation.sql`: verification columns on `role_assignments` (`pending` by default), a trigger that stops members from verifying themselves, a permission catalog and `has_permission()`, an append-only audit table, and a guard that keeps the last Role Admin in place.
- `00028_role_approval.sql`: the approver table (`role_type_approvers`), scope helpers, the functions `verify_role`, `reject_role`, `revoke_role`, `assign_role`, `assign_role_by_email`, `assign_role_by_email`, `list_role_requests` and `count_role_requests`, and the trigger that re-checks a role when a member moves.
- Revoking Event Admin deactivates its assignment immediately. The existing `is_event_admin()` check is unchanged on purpose. Switching conference admin over to the new permissions is a later change.

**App**

- `src/app/choose-role/`: the request page. `src/lib/role-prompt.ts` holds the "no open role" check, and `src/app/(app)/layout.tsx` applies it.
- `src/app/(app)/admin/roles/` and `src/app/(app)/roles/requests/`: the super-user portal and the approver inbox.
- `src/components/roles/`: the request list, review dialog, assign dialog and place picker.
- `src/lib/supabase/queries/roleRequests.ts`: wrappers around the database functions. The database makes every decision. The UI only hides what would be refused.
- `src/lib/supabase/onboarding.ts`: saving a profile no longer erases an approval.
- `/dev-login`: a local-only sign-in page for test accounts. It does nothing outside local development.

**Scripts** (`scripts/roles/`, all dry-run by default)

- `seed-super-users.sql`: makes two people super users.
- `reset-role-verification.sql` and `restore-role-verification.sql`: send every role back to pending (with a backup table), and undo that.
- `scripts/dev/seed-local.ts`: creates the 20 local test accounts.

## Testing it

### Automated

```bash
bunx tsc --noEmit
bun run lint
bun run test                      # unit tests

# Database rules. Run these on a freshly reset database (`bunx supabase db reset`):
# the test accounts from seed-local.ts add super users and members the tests don't expect.
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/tests/roles_foundation.sql
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/tests/roles_approval.sql

# Browser tests as the test accounts (needs the local stack and dev server running)
E2E_LOCAL_ROLES=1 bunx playwright test e2e/roles.spec.ts
```

### Local setup

You need a container runtime. On an Apple Silicon Mac, install **OrbStack** from orbstack.dev (the Apple Silicon download, not the Intel one), and open it once so it is running. Then, from the repo root:

```bash
bun install
bunx supabase start                                      # first run downloads images; takes a few minutes
./scripts/dev/write-local-env.sh                         # writes .env.development.local (gitignored)
bun --env-file=.env.development.local scripts/dev/seed-local.ts   # creates the 20 test accounts
bun run dev
```

Then open `http://localhost:3000/dev-login/` and click an account. No password is needed.

What each step does:

- `supabase start` runs the full local stack (database, sign-in service, API, Studio at `http://127.0.0.1:54323`). Migrations and the geography seed (4 regions, 22 subregions, 118 NeighborNets) are applied automatically.
- `write-local-env.sh` points the app at that local stack and turns on the dev sign-in page. It never overwrites an existing file and never prints the keys. `.env.development.local` overrides `.env.local`, which holds the production keys, so development cannot touch production.
- `seed-local.ts` creates the test accounts and their role requests. It is safe to run again, and it refuses to run against a non-local database. Run it any time to put the test data back to its starting state.
- To wipe the database and start clean: `bunx supabase db reset`, then run the seed script again.
- To stop: `bunx supabase stop`. To go back to the shared project, delete `.env.development.local`.

If you see onboarding instead of the app after a database reset, your browser still has an old session. Clear the site's cookies or use a private window.

### Manual walkthrough

Switch accounts on `/dev-login/` between steps. Each part builds on the one before it.

**1. A member with no role asks for one**
1. Sign in as **Ordinary member, no roles**. You land on **Choose your role**.
2. Go to `/home/`. You are sent back.
3. Pick **Core Team Member**. A "Which NeighborNet?" field appears, and the button stays disabled until it is filled. Check the "What happens next" box.
4. Send the request. You land on home, and **Profile → YM Roles** shows **Awaiting approval**.
5. Sign in again as the same account. You are not asked again.

**2. Super user**
1. Sign in as **Super user 1 (Role Admin)**. You go straight to home.
2. Open **Admin → Roles**. About 7 requests are pending, and the sidebar shows the count.
3. Approve the **National Coordinator** request. The card disappears and the count drops at once.
4. Use **Assign role** to give someone a role. Assign a role that is already held and tick replace-holder, and the old holder is replaced.
5. Open **Assign role → By email**, enter a new `@youngmuslims.com` address and pick **NS Member**. The toast says they haven't signed in yet. A `@gmail.com` address is refused.

**3. Down the hierarchy**
1. **Regional Coordinator, Region A**: **Role requests** shows only the Sub-Regional Coordinator claim from the region. Approve it.
2. **Regional Coordinator, Region B**: the list is empty.
3. **SRC A1**: two NeighborNet Coordinator claims for one NeighborNet. Approve one, and the other is refused with "already filled".
4. Still as **SRC A1**: decline the other. A blank reason is rejected, and a reason works.
5. **Cabinet Department Head**: the Team Lead claim appears, and the team picker only offers teams in your department.
6. **Team Lead (verified)**: no Admin menu and no Role requests link.

**4. What the claimants see**
- **Claims NNC, same NeighborNet** (declined): sent to Choose your role. `/profile/` shows **Not approved**.
- **Claims Team Lead**: **Verified** once approved.

**5. Access and layout**
- As **Ordinary member, no roles**, click "I don't hold a role right now". Then open `/admin/roles/`. You are sent to home.
- Check the request page and the approver pages at 375, 393 and 430 px wide. Buttons stay visible and nothing overlaps.

To start over, run the seed script from the setup steps again.

### Real Google sign-in

The test accounts bypass Google, so check it once separately. Add `http://localhost:3000` to the Google client's Authorized JavaScript origins, then add this to your local `supabase/config.toml` (keep it out of commits, because Supabase preview branches read that file) and run `bunx supabase stop && bunx supabase start`:

```toml
[auth.external.google]
enabled = true
client_id = "<the NEXT_PUBLIC_GOOGLE_CLIENT_ID value>"
secret = "not-used-by-id-token-flow"
skip_nonce_check = true
```

Then sign in at `/login/` with a real `@youngmuslims.com` account. You should be linked to your profile, complete onboarding, and then see Choose your role. To see the admin pages, make yourself a super user locally with `seed-super-users.sql`.

## Rolling it out to production

Do these in order, with the owner's approval at each step. The migration goes first because the app code reads what the migration creates.

1. Back up the database.
2. Dry-run 00027, then 00028, inside `BEGIN; … ROLLBACK;`.
3. Apply 00027 and 00028. Check whether the Supabase GitHub integration applies migrations when `main` is merged.
4. Dry-run `seed-super-users.sql` with both emails, then run it again with `-v commit=1`. Both people must already have a row in `users` (from the Google Workspace sync). They do not need to have signed in.
5. Merge the app code.
6. Sign in as each super user and confirm Admin → Roles appears and no role prompt shows.
7. Every other member is asked to choose a role at next sign-in, because all roles were deleted.
8. Re-grant Event Admin to the people who had it. Their old rows show as pending.

Rollbacks for both migrations are in `supabase/rollbacks/`. If the sequence goes wrong after step 3, run them in reverse order.

## Known gaps and follow-ups

- No email or push notifications yet.
- The home page's "Who you are" line lists a pending role without its status.
- No bulk import, hierarchy view or audit-log page in the portal yet.
- Conference admin and its database rules still use `is_event_admin()`. Moving them to `has_permission()` is a separate change.
- The live cabinet structure needs confirming. The org docs show 8 departments and `seed.sql` has 6.
- Real Google sign-in has not been smoke-tested on localhost yet.
