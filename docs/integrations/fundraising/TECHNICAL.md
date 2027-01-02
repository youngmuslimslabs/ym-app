# Fundraising technical setup (IT)

Start with the [Ramadan launch guide](README.md) for ownership and go/no-go decisions.


### Architecture and boundaries

`Nizam → signed webhook → canonical USD-cent operations → Supabase ledger →
summary/recap API → YM App`

Four private tables: `fundraising_drives`, `fundraising_nizam_campaigns`,
`fundraising_nizam_lines`, and `fundraising_nizam_operations`. Only server-role
RPCs read/insert ledger records. Ordinary YM members cannot access raw ledger
tables or provider data. UI responses include only aggregate totals, anonymous
receipt IDs, and the authorized SR's standings and UUIDs. No donor names, raw
events, payment IDs or service credentials leave the server. Reads refresh every
ten seconds; recap uses a rolling 24 hours with New York daily dismissal.

### Temporary Nizam diagnostics

The candidate parser is based on synthetic version `2026-07-01`: envelope
`id/type/created/api_version/organization/data.object`; transaction `lines[]`
with campaign, principal, covered fee, total and settled fields; refund
`data.refund.lines[]` with refund ID, original `order_line_id`, campaign ID,
gross and covered fee. The example 5300 gross − 300 fee = 5000 principal
matches integer USD minor units, but provider terms still need confirmation.

On a disposable preview only, set:
- `YM_NIZAM_PROBE_ENABLED=true`
- `YM_NIZAM_PROBE_TOKEN` (random 32+ characters)
- `YM_NIZAM_PROBE_EXPIRES_AT` (absolute UTC expiry within 24 hours)
- `YM_NIZAM_PROBE_SECRET` (the existing **test** signing secret)

Set the test webhook to the isolated preview URL at
`/api/fundraising/nizam/probe/?key=<temporary token>`. Treat the URL as a
credential. Send both test event types. The probe reports matching candidate
signature formats, header names and parser status, never raw data. A 200 with
no signature matches is not a verification. Confirm the exact contract with
Nizam and implement it using the unmodified raw request body. After verification,
disable the probe, remove its secrets and temporary URL, and use a separate
live signing secret. The production handler is
`/api/fundraising/nizam/webhook/`.

### Map campaign IDs (database owner only)

Obtain the official provider IDs and use the read-only active roster:

```sql
select n.id as nn_id, n.name as nn, s.id as subregion_id, s.name as subregion
from public.neighbor_nets n
join public.subregions s on s.id = n.subregion_id
where n.is_active
order by s.name, n.name, n.id;
```

Prepare a private, untracked manifest:
`{"driveId":"<drive UUID>","mappings":[{"nnId":"<NN UUID>","campaignId":"<actual provider ID>"}]}`.
Include the complete active roster. Generate the SQL dry run:

```sh
bun scripts/platform/fundraising-campaign-mapping.ts /private/path/mapping.json > /private/path/mapping-preview.sql
```

The script never connects directly to a database. With the migration and
disabled drive in place, run the generated SQL using approved database owner
access. Review the full campaign ID → NN UUID/name → SR UUID/name report and
count with Finance. It rolls back by default. After sign-off regenerate with
`--apply`, review and run the insert-only transaction. It does not enable
ingestion. Never commit live manifests or credentials.

### Checks

- `bun run test -- src/lib/fundraising/` — authorization, scoping,
  demo UI/snapshot, parser, diagnostic signatures and canonical webhook path.
- `scripts/platform/test-database.sh` — migration replay and
  `supabase/tests/fundraising.sql` in an empty **local** database.
- `bun run test:e2e -- e2e/fundraising-recap.spec.ts e2e/fundraising-snapshot.spec.ts`
  — responsive dashboard, recap and export. Use an isolated preview for
  real signed-in member and Nizam tests.
- `YM_FUNDRAISING_DEMO=true` only in development — clearly labeled sample data
  and Debug menu; no live ingestion or read access.

The Google runtime dependency was removed from this feature branch. The older
external dashboard and Apps Script project have not been deleted or modified.
