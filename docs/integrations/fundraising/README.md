# Ramadan fundraising — launch guide

The YM App Fundraising tab displays confirmed Nizam donations, national NN/SR
rankings, each member's own subregion standings, daily recaps, and shareable
snapshots. It is available only to signed-in YM members. The dedicated dashboard
has a Back to YM link; demo controls exist only in local development.

**Current status: not ready to accept live donations.** The ledger and read
APIs are implemented and the test payload shape is known. Nizam's real
signature contract has not been verified; the production receiver intentionally
refuses deliveries until it is. Campaign IDs have not been mapped, and no
production migration or activation has been performed.

## Who does what, and when?

These are proposed responsibilities; the IT and fundraising leads should confirm
the named owners and backup contact before Ramadan.

| Stage | Owner | What must happen |
| --- | --- | --- |
| Before merge | YM IT maintainer | Review UI and authorization, pass CI, run the database migration and regression tests in a disposable database, and verify a signed-in isolated preview on desktop and mobile. Confirm production flags stay off. |
| Before campaigns open | Fundraising lead + NN/SR coordinators | Confirm the campaign roster and actual Nizam campaign IDs. Each SR coordinator checks their NNs' donation pages; a second reviewer cross-checks the IDs against the mapping report. |
| Before activating | YM IT / database owner + fundraising lead | Complete signed donation and refund tests, approve the goal and dates, apply the reviewed migration and mappings, reconcile any earlier receipts, and agree on the go/no-go decision. |
| Activation | YM IT / database owner | Enable the verified receiver, point Nizam at the approved HTTPS endpoint, verify reconciliation and repeat delivery, then publish the active drive to members. |
| During Ramadan | Fundraising lead + IT on-call | Compare net principal totals and refund totals against Nizam daily; investigate missing/unmapped events. If they differ, pause ingestion and reconcile before restarting. |
| After Ramadan | Fundraising lead + IT | Agree on the closing balance, account for late refunds, archive the drive when appropriate, and disable the receiver only once the reconciliation/export is complete. |

## 1. Before merge

Merging deploys the YM App; it does **not** need to activate the provider.

- Keep `YM_FUNDRAISING_ENABLED=false`, `YM_NIZAM_WEBHOOK_ENABLED=false`
  and `YM_NIZAM_PROBE_ENABLED=false` in production. The default receiver
  also fails closed while its verifier is unset.
- Pass focused tests, the normal app CI (types, lint, tests and builds), and
  the local database regression. Confirm the isolated preview can sign in,
  return to YM, share a snapshot and display correctly on desktop/mobile.
  Test a member in each of two NNs, a member assigned directly to an SR,
  an unassigned YM member, and an unauthenticated/outsider account.
  Duplicate NN names must remain distinct and only the matching NN UUID
  can be marked "Your NN."
- If the provider isn't ready, merge only with maintainer approval and the
  integration disabled. Members see **NOT LIVE** and a setup message,
  not demo figures or a fabricated zero. If an already configured read fails,
  the open dashboard retains its last confirmed totals and shows reconnecting.
  The live badge indicates a successful ledger read, not Nizam delivery health.

## 2. When the NN campaigns are created

Nizam records the fundraising campaign, not the SR. YM already knows each NN's
UUID and its parent SR. We use those existing relationships.

1. The fundraising lead obtains the authoritative campaign IDs and donation
   URLs from Nizam's campaign detail/export, not guessed names or old links.
2. Each SR coordinator checks that the actual Nizam page belongs to their
   NeighborNet; the fundraising lead pairs it with the ID of the corresponding
   NN from YM's roster. Keep a private review list: campaign ID, URL, NN name,
   NN UUID, SR name/UUID, verifier and date. If names collide, check the page
   and UUID, not just the display label.
3. IT generates the [dry-run mapping report](TECHNICAL.md#map-campaign-ids-database-owner-only). Compare every
   row against the verified list, confirm the active NN roster count, and
   approve the insert. The tool rejects duplicate IDs, inactive/missing NNs,
   incomplete coverage and conflicting existing attribution.
4. If one campaign will **open late but already has its correct campaign ID**,
   include its mapping now; its zero balance remains legitimate until donations
   arrive. If even one active NN's campaign does not yet exist, the complete
   roster validation intentionally blocks the mapping/activation. Keep the
   existing fundraising process available; do not invent placeholders or
   silently omit it. A staged rollout would require a separately reviewed
   scope change. The expected roster was 118 active NNs, but recheck when
   mapping because membership/geography can change.

## 3. Signed isolated test before activation

**Help needed from IT/Nizam:** an approved isolated HTTPS deploy preview with a
disposable Supabase database, test YM logins and an approved Google sign-in origin; access to the existing Nizam
test webhook and signing secret via a secure environment-variable manager; the
official signature header(s), signing bytes/algorithm/encoding, timestamp and
retry rules, organization identity, amount units, covered-fee treatment,
partial-refund identity and history/replay options. Do not put secrets into
Git or send them in chat.

The December 31 synthetic deliveries (success and refund) had HTTP 200 responses
from the previous probe. That shows delivery, not cryptographic verification.
The observed payload shape has a candidate parser; the provider-specific
verifier is deliberately not wired into the real endpoint.

Run these two independent checks:

- **Signature diagnostic:** temporarily enable the expiring, synthetic-only
  [probe on an isolated HTTPS preview](TECHNICAL.md#temporary-nizam-diagnostics). Deliver Nizam's signed success and refund
  tests, confirm exact signatures against the agreed provider contract, and
  implement that contract in the real receiver. Bad signatures, modified
  bytes, and out-of-policy timestamps must be rejected without a write.
  A successful synthetic test never enters the financial ledger.
- **End-to-end financial test:** use the provider's supported isolated test
  transaction/refund workflow with genuine transaction/operation identities
  (not the synthetic `de_test_` delivery IDs that are intentionally excluded
  from the ledger). Map two test campaigns to two fixture NNs in different SRs.
  Confirm all three levels against the provider after each action:

| Action on test NN A (NN B unchanged at $300) | NN A | SR A | National total |
| --- | ---: | ---: | ---: |
| Initial $500 verified donation | $500 | $500 | $800 |
| Retry of the same delivery | $500 | $500 | $800 |
| $350 partial refund | $150 | $150 | $450 |
| Retry of that refund | $150 | $150 | $450 |
| Remaining $150 refund | $0 | $0 | $300 |

This assumes the test SRs contain only the two fixture NNs and that amounts are
credited principal, excluding covered fees. Compare the authorized member views,
national rankings, net totals and underlying operation IDs. Also test multi-line
donations, out-of-order refunds, and any earlier receipts. The canonical SQL
regression exercises these behaviors with synthetic fixtures; it does not
prove Nizam signature verification. If Nizam cannot provide a true isolated,
signed financial workflow, maintainers must agree on a safe equivalent test
before enabling live ingestion; the synthetic signing probe alone cannot pass
the financial check.

## 4. Activate without duplicating earlier donations

The fundraising lead provides the approved goal, dates, campaign list and a
reconciled Nizam export at a known cutoff. IT/database owner:

1. Apply migration `00034_fundraising.sql` once, after approval; prepare the
   drive with `active=false` and `accept_nizam=false`. Review and insert
   verified mappings. Keep the existing Google dashboard running unchanged.
2. Choose the cutover at or before the **earliest eligible donation**, not
   simply the day the new dashboard launches. If there is earlier activity,
   obtain all qualifying settlements and refunds, including original transaction,
   line and refund-operation IDs. Verify amounts and timestamps using the same
   canonical rules as the live receiver. Do not import aggregate sheet totals.
   There is no automated historical import adapter yet: agree on an approved
   provider export/API/replay and implement/test the historical import if needed.
   An unreconciled historical gap blocks activation.
3. With the verified signing adapter, set the isolated or approved live
   environment variables and enable the mapped drive's `accept_nizam`
   and the webhook. Backfill/replay verified operations and reconcile Nizam's
   records through the agreed cutoff, including overlap with incoming events.
   The ledger deduplicates by original transaction + line + operation kind/ID;
   retries with the same facts are no-ops. Conflicting identities or amounts
   reject the batch. Never simply add up an export and live totals.
4. Finance and IT jointly sign off on counts and net principal at national,
   SR and NN level, each mapped campaign's gross/fee/refund treatment, and a
   confirmed retry. When all match, publish the drive (`active=true`) and
   confirm member views. Only retire the previous dashboard after the new one
   is verified and an agreed rollback window has passed.

The database service role cannot change drive or mapping configuration. These
changes are the database owner's responsibility, not a member-facing feature.

## 5. If totals differ

**IT on-call** pauses the affected drive's ingestion immediately
(`accept_nizam=false`); leave the active drive and read API enabled to preserve
the last confirmed ledger totals. Disable/pause Nizam delivery if supported and
notify the fundraising lead that the board is temporarily stale. Do not erase
transactions, modify totals by hand, remap credited campaign IDs, or reset the
database. The old dashboard remains available during cutover if needed.

**Fundraising lead** compares the provider's campaign-by-campaign IDs, settled
principal and refunds as of the same cutoff. **IT** locates the missing or
conflicting operations, reviews the correction on the isolated preview and
replays the verified records from the provider with their original identities.
Unmapped campaigns return an ignored success response; do not assume Nizam
will automatically retry them. Recover any such eligible events explicitly
from delivery records or export. Verify paused/failed deliveries and replay
coverage as well. Both owners sign off on all three totals and retry behavior
before IT enables ingestion again. Communicate the restart and monitor for
further discrepancies.

For environment variables, mapping commands, data schema, and test commands, see the [technical setup reference](TECHNICAL.md).
