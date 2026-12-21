# Hamza PR review handoff

Repo: `youngmuslimslabs/ym-app`. Author: Hamza (GitHub `Hamzaa-2005`).
Reviewer: Omar. Reviews were done on 2026-10-09. **Re-check the live state of every PR before acting**, since Hamza may have pushed fixes, merged, or consolidated since then.

## Status at handoff

| PR | Branch → base | What it is | Our review |
|---|---|---|---|
| #89 | `fix/session-sheet-close` → `main` | Session sheet slides down on close (#57) | ✅ Approved, with a note to update the Next.js version in `CLAUDE.md` |
| #90 | `fix/perf-pass` → `main` | Speed fixes (cached user lookup, `getClaims`, people search, etc.) | ✅ Approved, no message |
| #91 | `fix/phase-2-bugs` → `fix/perf-pass` | Phone +1, pinch-zoom, `?next=` after sign-in, hide Event Admin, Admin Tools link | 🔴 Changes requested |
| #92 | `fix/backlog-tickets` → `fix/phase-2-bugs` | Onboarding stuck, check-in limits (migration `00025`), namesakes, attendees tab, live schedule | 🔴 Changes requested |
| #88 | `feature/design-system` → `main` | Brand tokens, fonts, Brothers/Sisters themes, `/design-system` page | 🔴 Changes requested |
| #93 | `feature/brothers-sisters` → `feature/design-system` | Brothers/Sisters field, onboarding step, theme (migration `00024`) | ⏸ On hold, comment posted |
| #94 | `feature/brand-foundation` → `feature/brothers-sisters` | Real YM logos switched by theme | ⏸ On hold, comment posted |
| #95 | `feature/redesign-pass-1` → `feature/brand-foundation` | Login and Home redesign ("Obsidian") | ⏸ On hold, comment posted |

Merge order: #89 is standalone. Stack A: #90 → #91 → #92. Stack B: #88 → #93 → #94 → #95 (#93 also merged in #90's commits).

CI only runs on PRs that target `main` (`.github/workflows/ci.yml`), so stacked PRs get no CI until the PR below them merges and GitHub retargets them.

## What we asked Hamza to fix

### #91 (changes requested)
- `src/lib/profile-completion.ts:125` counts system roles (Event Admin) toward the Roles section. Since this PR hides Event Admin everywhere, an Event Admin with no other roles sees Roles marked "done" while the section looks empty. Fix: filter with `isSystemRole` before the check.

### #92 (changes requested, detailed agent-ready comment posted)
1. `src/app/(app)/conferences/[conferenceId]/components/DaySchedule.tsx:49`: `dayEnded` uses `b.endMs <= nowMs`, but check-in stays open 60 min after a session ends (`GRACE_MS` in `lib/checkInWindow.ts`). The day folds up right when people check in to its last session. Fix: `b.endMs + GRACE_MS <= nowMs`, plus tests at +30 min (open) and +61 min (folded).
2. `supabase/migrations/00025_check_in_attempt_limit.sql`: parallel RPC calls all read the failure count before any insert, so a burst gets around the 5-attempt cap. Fix: `PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text || ':' || p_session_id::text));` before the count. Edit `00025` in place (not applied to prod yet).
3. Non-blocking: replace the custom `ModeButton` tab switch in `AttendeePicker.tsx` with shadcn `Tabs` (`src/components/ui/tabs.tsx`).

Important context: `00025` also fixes a live prod hole. The current `check_in_to_session` checks you in if `p_code` is NULL, so anyone signed in can check in to any session by calling the RPC directly. Getting #92 merged and `00025` applied matters for security.

### #88 (changes requested)
1. Netlify deploy preview fails on head `839d512` ("Deploy failed"). The GitHub build passes, and the 4GB `NODE_OPTIONS` bump did not fix it. Hamza must pull the Netlify log, fix it, and get the preview green.
2. Run the web-design-guidelines skill (https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) on the changed UI, with attention to contrast (muted text on Warm Snow, text on the dark sidebar, white on Jade in Sisters) and the global -2% letter spacing. Summarise the findings in the PR description.
3. Before/after screenshots at 375, 393, 430 and 1280px+ for: login, home, profile (edit) and `/people/[id]`, people (cards and table), a conference schedule with a session sheet open on mobile, admin conferences, the sidebar in each state, and `/design-system` in all three themes.
4. Update `CLAUDE.md` (brand colour still says `#254FA0`, and "Sidebar tokens use HSL" is now wrong) and the PR description (it says he'd only flag making `/design-system` public, but commit `53c49fe` did it).

Key concern Omar raised: this is a large change. Merging #88 restyles every existing screen (new fonts, warm background, Royal Blue `#234080` primary, dark sidebar). #95 later makes the sidebar white, so #88 and the brand stack should land close together.

### #93, #94, #95 (on hold)
Comments say they're impacted by #88 and will be reviewed after #88 is updated. Hamza was asked to **consolidate #93, #94 and #95 into one PR** based on the updated `feature/design-system` that:
- drops the #90 merge commits
- keeps the migration `00024` warning at the top (apply `users.side` before it reaches `main`)
- keeps the `brand-*` opacity fix and the white sidebar from #95
- includes the same viewport screenshots across General, Brothers and Sisters

## Things worth knowing
- **Migrations needing owner approval before prod:** `00024` (in #93, adds `users.side`, required before that code ships) and `00025` (in #92, check-in limit plus the NULL-code security fix).
- **Not filed yet:** `check_in_to_session` never checks that the member is attending the conference or that check-in is open. The code is the only protection. Could be its own ticket.
- **#90 trade-off:** the sidebar now refreshes only on load and window focus (at most every 30s), so new admins or attendees don't see their sidebar links until they refocus or reload.
- **#88 claimed tests fail on `main`:** 7 failures in `ConferenceOnboardingBanner.test.tsx` (`localStorage.clear is not a function` under jsdom 29). This may need its own ticket.
- **Review style Omar wants:** short summaries, no em dashes, and comments written so Hamza's coding agent can act on them (file paths, line numbers, a code snippet with the fix, how to test). Each GitHub comment ends with the Claude Code footer.
- **GitHub access:** the GitHub MCP tools were retired. Use `gh api` REST (`gh pr` / GraphQL commands fail). CI is at `gh api repos/youngmuslimslabs/ym-app/commits/{sha}/check-runs`.
