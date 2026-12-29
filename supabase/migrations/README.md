# Database Migrations

## Session code rollout

1. Install the admin function in 00030 after verifying 00026.
2. Deploy the matching editor and confirm an event admin can read and edit a session.
3. Apply 00031 promptly. Until this step, the legacy table grant still exposes codes.
4. Check an attendee schedule and the admin editor. Run the permission tests on an isolated database.

Grant each new public schedule column by name to authenticated readers.
Never grant table-wide SELECT on sessions. It would expose check-in codes.
For recovery, keep the column grants and restore the matching editor and admin function together.

## Layout

- **`00001_initial_schema.sql`** — the entire database structure (enums, tables,
  indexes, functions, triggers, RLS, realtime) in one consolidated baseline.
- **`../seed.sql`** — canonical reference data (`role_types` only). Wired into
  `config.toml` `[db.seed]`, so it loads automatically after migrations on reset.
- **`../seed/*.sql`** — dev/test fixtures (mock users, conference smoke test,
  feedback eyeball), run **by hand**, never part of an automated reset.

## History

Squashed **2026-07-06** from the previous `00001`–`00019` chain. That chain had
accreted fix-on-fix migrations and a `_run_all.sql` bootstrap that had silently
drifted (missing the entire conferences feature, `sync_logs`, and the `system`
role category). The baseline was **reconstructed from the live schema via catalog
introspection** (exact function bodies, policies, constraints, indexes), then two
sets of changes were folded in:

1. **Cabinet naming** — `departments`→`cabinet_departments`, `teams`→`cabinet_teams`,
   `scope_type` `department`/`team` → `cabinet_department`/`cabinet_team`, and the
   role "Department Head" → "Cabinet Department Head".
2. **Additive** — `conferences` scope (`scope_level` + `region_id` + `subregion_id`
   + `point_of_contact_user_id` + hierarchy CHECK); `memberships.subregion_id` with
   the location CHECK relaxed to "at most one"; `is_expansion` on the three geography
   tables.
3. **Restored integrity guards** — re-added unique indexes the intended `00007`/`00008`
   migrations defined but that were missing from live (live had been bootstrapped from
   the drifted `_run_all.sql`): onboarding double-submit guards on `role_assignments`
   and `user_projects`, one-active-membership-per-user, and unique NeighborNet names
   within a subregion.

## Rebuilding

The remote pre-prod DB was **rebuilt from this baseline on 2026-07-06** — its
migration ledger now holds only `00001`. Data was all seed/fake and was wiped;
real users re-sync from Google Workspace. It will be wiped + rebuilt once more
before real users onboard.

To rebuild from scratch locally (requires Docker):

```bash
supabase db reset   # applies 00001_initial_schema.sql, then ../seed.sql
```

Without Docker, the remote can be rebuilt directly (what was done on 2026-07-06):
`pg_dump` a backup, then `psql --single-transaction` a drop-public-objects +
`\i 00001_initial_schema.sql` + `\i ../seed.sql` script (atomic — rolls back on
any error), then reset `supabase_migrations.schema_migrations` to a single row.

> ✅ **Replay-verified 2026-07-06.** Applied atomically to the linked remote
> (Postgres 17.6) via `psql --single-transaction` (drop → baseline → seed, zero
> errors — a clean replay), migration ledger reset to this single baseline, and
> `src/types/database.types.ts` regenerated (`bunx tsc --noEmit` clean). A
> `pg_dump` backup was taken first.

## Profile release and future role writes

Deploy the versioned profile client from #158 first. Verify a save with an authorized test account.
Apply 00032 immediately after that check. During the gap, old tabs can still write.
After 00032, old profile tabs must reload. Confirm the legacy request returns 409.

For onboarded members, each direct profile edit and each own role or project mutation
must request the returned row. Use an explicit owner, ID and version for existing entries.
Select the resulting updated_at and check for a missing row. The return preference only
identifies compatible clients. RLS and the version predicate still protect the write.

Before #123 ships, reconcile its profile changes with #158. Review requestMyRole and
saveRoleAssignments with 00027, 00028 and 00032. Verify role requests, edits and removals
as an onboarded member. Keep the legacy guard in place.
