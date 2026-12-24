# Role verification & approval — manual test plan

Run on a **local Supabase with the seeded personas** (never prod). Automated coverage already
exists for the database rules (`supabase/tests/roles_foundation.sql`, `roles_approval.sql`) and the
profile-save path (`src/lib/supabase/onboarding.saveStep3.test.ts`); this plan covers what only a
browser can: the screens, the sidebar and real sign-in.

Personas (fake `qa.*@youngmuslims.com`, shared local password): two super users; a National
Coordinator; Regional Coordinators for two regions; SRCs in two subregions; NNCs in two NeighborNets;
Core Team claimants; Cabinet Dept Heads / Team Leads / members in two departments; a Regional Cloud
Rep and Cloud Coordinators; and edge users (no membership, custom role, two roles).

## 1. Sign-in and linking
- [ ] A super user signs in with real Google (`@youngmuslims.com`) → lands on /home, no errors.
- [ ] A super user who has never signed in is linked on first login (their Role Admin role is already there).
- [ ] A non-`@youngmuslims.com` Google account is rejected.

## 2. Sidebar and access
- [ ] Super user: sidebar shows **Admin → Roles** (with a pending count), even if not an Event Admin.
- [ ] Event Admin who is not a super user: Conferences and Admin Tools, **no** Roles item.
- [ ] SRC / NNC / Dept Head with requests to decide: an **Approvals → Role requests** item with a count; none when the inbox is empty.
- [ ] Ordinary member: no Admin or Approvals groups. Opening `/admin/roles` directly redirects to /home.
- [ ] Open `/roles/requests` as an ordinary member: empty state, no error.

## 3a. Choose your role (sign-in prompt)
- [ ] A member with no pending or verified role is sent to **Choose your role** after sign-in; opening `/home/` by hand sends them back.
- [ ] A role tied to a place shows a location field (pre-filled from their own area); the button stays disabled until it is set.
- [ ] A national role shows no location field. "What happens next" names who reviews it.
- [ ] Sending the request lands on home; the profile shows **Awaiting approval**; signing in again does not ask.
- [ ] A declined-only member is asked again; their profile shows **Not approved**.
- [ ] "I don't hold a role right now" skips for the browser session only; a new session asks again.
- [ ] Super users and anyone with a pending role are never asked.
- [ ] 375 / 393 / 430 px: the card, the role list and the location picker fit and are usable.

## 3. Member side
- [ ] Add a role on the profile or in onboarding → saves, shows **Awaiting approval**.
- [ ] Re-save the profile without touching roles → a verified role **stays Verified**.
- [ ] Change the role type of a verified role → drops back to **Awaiting approval**.
- [ ] A declined role shows **Not approved**; the member can delete it and ask again.
- [ ] Event Admin is not listed among the member's editable roles.

## 4. Approving down the hierarchy (each step as that persona)
- [ ] Super user verifies a National Coordinator claim → Verified; audit shows actor and reason.
- [ ] A super user cannot approve their own claim; the other super user can.
- [ ] RC approves an SRC in their region; the RC of the other region does not see it.
- [ ] SRC approves an NNC (scope filled in from the member's NeighborNet); a second NNC for the same NeighborNet is refused ("already filled").
- [ ] NNC approves Core Team in their own NeighborNet only.
- [ ] Dept Head approves a Team Lead and must pick a team inside their department; Team Lead approves Team Members of their team only.
- [ ] Regional Cloud Rep approves a Cloud Coordinator; a region-less subregion shows only for super users.
- [ ] Approve with changes (Change button): pick a different role; the original claim is in the audit log.
- [ ] Decline needs a reason; the member sees "Not approved".
- [ ] A member with no NeighborNet shows **Needs location**; the approver must choose one.
- [ ] A custom (typed-in) role is **Custom role**: only a super user can map it to a real type.

## 5. Super-user portal
- [ ] **Assign role**: pick person, role, place → verified immediately.
- [ ] **Assign role → By email** with a new `@youngmuslims.com` address → verified; toast says they haven't signed in. Non-YM or malformed address is refused.
- [ ] When that person later signs in with Google they are linked to the same profile, see the role as Verified, and are not asked to choose a role.
- [ ] A refused assignment (filled slot, missing place) leaves no empty profile behind.
- [ ] Assign into a filled slot → shown the current holder; "Replace and assign" ends their term (history kept).
- [ ] Assign a Role Admin → the new person sees Admin → Roles on next focus.
- [ ] The last Role Admin cannot be removed.

## 6. Edge cases
- [ ] Approver's own role expires or is revoked while their inbox is open → their next action is refused.
- [ ] Two approvers click Approve on the same claim → one succeeds, the other sees a conflict and a refreshed inbox.
- [ ] Edit a pending role while it is open in another tab. Both Approve and Decline must refuse the old version.
- [ ] Reactivate a replaced role from the profile. It must return to pending and require a free slot.
- [ ] Revoke Event Admin and confirm conference access ends immediately.
- [ ] Grant a role while the member has an old profile form open. Saving that form preserves the grant.
- [ ] A member moves to a different NeighborNet → their NeighborNet-scoped role returns to Awaiting approval.
- [ ] Mobile widths 375 / 393 / 430: dialogs fit, buttons reachable, pickers usable.

## 7. Prod smoke test (after rollout, super users only)
- [ ] Both super users sign in and see Admin → Roles.
- [ ] Assign one real role, approve it, confirm it shows Verified on the member's profile, then revoke it.
- [ ] Event Admin conference admin still works for current admins (`is_event_admin` is unchanged).
