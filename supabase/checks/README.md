# Directory release check

This check preserves the current member contact visibility. It changes no permissions.

## Run on an authorized target

1. Confirm the database, environment and migration ledger. The shared Supabase project holds production data.
2. Open a fresh connection with catalog access. Use a read-only account when available.
3. Run only the following command for the target. Use a connection string supplied through the environment.

```sh
psql -X --dbname="$RELEASE_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/checks/directory-release.sql
```

4. Record the environment, time, app commit, migration versions and result in the release notes. Keep credentials private.
5. Stop release on an error. Compare the reported object with the reviewed migrations. Resolve any difference before rerunning.

The SQL opens a read-only transaction and reads catalog metadata only. A pass confirms the expected directory policy expressions, table protections, linked identity checks, identity trigger and selected RPC grants. The check targets PostgreSQL 17 and the 00026 contract. Intentional changes to the policies or their rendered SQL can fail the check. Review and update the contract when role approval work lands.

The check follows dependencies from the five directory tables. It rejects public materialized views and public views without invoker security on those paths. It also rejects additional public security definer functions that allow anonymous execution. The four exceptions match migration 00026 by signature. This does not verify all function bodies, indirect access through functions, or other exposed schemas.

The October security audit reports PostgreSQL 17. Confirm the target major version before release. The check stops on other versions until someone validates the policy text and updates the check.

The check cannot prove the migration history, every grant, API behavior or the behavior of a hosted account. It does not apply a migration. Never restore broad grants just to make a check pass.

## Verify behavior on a disposable database

Run `bash scripts/platform/test-database.sh` with TEST_DATABASE_URL pointing to an empty local database. This runner creates roles, schemas and synthetic accounts. Never run the test harness against the shared project.

The runner also verifies that the check rejects unsafe views, a new anonymous owner function and disabled row security. Each test rolls back its fixture.

The tests exercise anonymous, unlinked, outside-domain, ordinary member, organizer and provisioning access. They verify current contact visibility, deny changes to other profiles, and protect login identity and system roles.
