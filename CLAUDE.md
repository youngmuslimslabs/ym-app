# YM App - Claude Code Rules

## Stack
- Next.js 15.5.31 (App Router), React 19, TypeScript (strict), Tailwind CSS 3, shadcn/ui (new-york style)
- Supabase (Auth + Database), Google OAuth
- **Package manager: Bun** (`bun install`, `bun run dev`, `bun run build`)

## Code Conventions
- Always TypeScript, `@/*` path alias → `./src/*`
- `interface` for objects, `type` for unions/intersections
- Server Components by default, `'use client'` only when needed
- Extract primitive values for useEffect deps to prevent infinite loops
- Absolute imports ordered: React/Next → external → internal → types

## UI & Design System
- **Read `DESIGN.md` (repo root) before UI work**, and use the `ym-design` skill. `DESIGN.md` is the look and the rules; it also serves one-off pages outside this repo.
- **shadcn/ui first** — only create custom components if shadcn doesn't have it
- **Icons: lucide-react only** — never `@radix-ui/react-icons` or `react-icons`. Show them with `<Icon icon={...} />` from `@/components/ui/icon` (sizes sm 16, md 20, lg 24; 2px stroke).
- **Only design system colors** — never arbitrary colors (`bg-amber-500`, etc.)
- **Search before creating components** — Before writing any new component, grep the codebase for one that already does the job, or one you can extend with a prop/variant. Only create a new component if (a) no existing one fits AND (b) no existing one can be extended cleanly. Examples: people-table-with-selection → extend `PeopleTable` with a `selection` prop, don't write a `PickerTable`. New button style → add a CVA variant in `button.tsx`, don't fork.
- **Reuse is a component, not a copy-paste** — add a variant to an existing CVA primitive when it fits, otherwise extract a new component before the second caller appears.
- **Notifications: use Sonner via `import { toast } from 'sonner'`** — never inline status strips inside Sheets/Dialogs. Toaster is mounted globally in `src/app/layout.tsx` at `bottom-center`, above the bottom bar on a phone. A message for an action that can be reversed with certainty has an `Undo` action. Inline error chrome (e.g., destructive border around a wrong-input field) is the right pattern for validation correction; toasts are for transient confirmations and unexpected errors.
- OKLCH color tokens in CSS variables, Tailwind wraps with `oklch(var(...) / <alpha-value>)`
- Sidebar tokens use HSL (separate system from main OKLCH tokens)
- Brand tokens: see `docs/technical/brand-tokens.md`. Royal `#234080` is primary, Obsidian `#171725` is text, Snow `#FCFAF8` is the background, Jade `#397451` is success. Light theme only, no dark mode.
- Fonts: Figtree for all text (`font-sans`). Boldonse (`font-display`) only for big numbers, Login, Welcome and success moments.
- Animations: `duration-200` standardized across custom components (shadcn primitives keep their own timing). The named motion classes in `globals.css` ("Motion pass") have their own times; see "Motion" in `docs/technical/brand-tokens.md`. Each motion has one purpose and stops with "Reduce motion".
- **Screen title:** `PageHeader` from `@/components/layout/page-header`. Groups inside a screen: `PageSection`.
- **Lists:** `RowList` + `ListRow` (`@/components/ui/list-row`), not a grid of cards. Card padding where a card is needed: `p-6`.
- **Empty and error states:** `StateMessage` (`@/components/ui/state-message`). Left aligned text, no icon, no emoji. `kind="error"` for a failure, with a "Try again" action. An empty state and a failed load must never look the same.
- **Navigation:** the four sections live in `PRIMARY_NAV` (`@/components/layout/nav-items`). The phone bar and the side menu both read it.
- Responsive: test at 375px, 393px, 430px, 1280px+

### ExpandableCard Sections (Roles, Projects, Education)
All profile list sections use `ExpandableCardList` → `ExpandableCard` and must stay consistent:
- **Badge text**: Always `"Current"` (never "Active" or other variants)
- **Subtitle separator**: `•` (U+2022 BULLET) via `parts.join(' • ')`
- **Read-only fields**: Key identifying fields always show with `'—'` dash fallback. Description/notes only shown if content exists.
- **Section descriptions**: "Your [noun]" in edit mode, drop "Your" in read-only
- **Empty state**: Only in read-only mode (`!isEditable`). Edit mode shows just the "Add" button.

## State Management
- **React Context** for multi-page state (OnboardingContext)
- **React Context** for cross-sibling mode flags on a single page — see `ProfileModeContext` (`isEditable`) used by `/profile` (edit) and `/people/[id]` (read-only). Prefer this over prop-drilling a flag through every section component.
- **Custom Hooks** for single-page form state (useProfileForm)
- Server Components + prop drilling for simple cases

## Supabase Patterns

**Resolve FK display names at query level — never do a second client-side fetch:**
```typescript
// ✅ Join in .select() so names arrive with the data
.select('*, role_types(name), amir_user:users!fk_name(first_name, last_name)')
// ❌ Fetching UUIDs then resolving with a second query
```

**Read-only vs edit mode:** Read-only components use pre-resolved names (zero extra fetches). Edit mode fetches dropdown options behind `if (!isEditable) return`.

**Safe writes — insert-first-then-delete, never delete-all-then-insert:**
```typescript
// 1. Get existing IDs → 2. Insert new → 3. Delete old (only after success)
```

**Use `.maybeSingle()` not `.single()`** when 0 or >1 results are possible.

**DB functions return `{ success: boolean; error?: string }`** — distinguish "not found" vs "connection error", never fail silently.

**Migrations:** schema is **one consolidated baseline** (`supabase/migrations/00001_initial_schema.sql`) + `supabase/seed.sql` (role_types only). For any DB change — edit baseline/seed, run SQL, back up, regen types — use the **`ym-db-changes`** skill. Use unique constraints to prevent race conditions.

**Auth is Google Identity Services (`signInWithIdToken`), NOT an OAuth redirect flow.** Login = `GoogleSignInButton` (client-side ID-token JWT) → `signInWithIdToken`. The Google Cloud setting that matters is **Authorized JavaScript origins**, not redirect URIs — `redirect_uri_mismatch` cannot occur in this flow. `/auth/callback/route.ts` (`exchangeCodeForSession`) is **dead code** today (nothing links it); it only activates if you enable email confirmations/magic links — at which point `trailingSlash: true` starts mattering for that route.

## PostHog Patterns

- **Route handlers must `await getPostHogServer().flush()` before returning** — Netlify freezes the process after response; unflushed events are lost. (await logger calls too, because the HTTP export is asynchronous.)
- **Wrap every PostHog/logger call in its own try/catch inside error handlers** — observability must never affect the request path or suppress a `{ success: false }` return.
- **No PII in event properties or log bodies** — only counts, booleans, IDs, error messages, and path strings. Never query text, filter values, phone numbers, or email addresses.

## Git
- Conventional commits: `feat:`, `fix:`, `docs:`, etc.
- Create regular PRs by default; use a draft only when explicitly requested.
- **NEVER include Claude as co-author or add AI-generated footers**
- Branches: `main` is the integration branch; cut `feature/*` from `main` and merge back to `main`
- Pre-prod, no `dev` or staging branch — revisit when we go to production
- Always verify current branch before making edits
- **Always mirror to remote**: immediately `git push` after every commit, and when creating a new branch also create it on the remote (`git push -u origin <branch>`) — never leave local commits or branches unpushed.

### Worktrees
- Keep the primary checkout in `ym-app`. Create all linked worktrees, including PR reviews, under `../ym-worktrees/<task>` relative to that checkout. Use the same folder for temporary test copies.
- After a PR merges, remove its worktree. At the start of each session, check for PRs that merged between sessions.
- Use `git worktree list` to identify linked checkouts. Confirm GitHub reports the PR as merged and its final head SHA matches the worktree HEAD.
- Check for active users, running processes, locks, local changes, untracked files and valuable ignored files. If uncertain, keep the worktree and report why.
- From the primary checkout, run `git worktree remove <path>` without force. Verify removal with `git worktree list`. Keep the primary checkout and branches.
- Remove temporary test copies after verification. Preserve unique files before cleanup.

## Project Roadmap
- **`docs/project-todos.md` is the single source of truth for what's left.** At the **end of every session**, update it: mark finished items `✅ **[DONE]**` (with a one-line note on how/where verified), add any newly-discovered work, and correct status that has drifted. Don't leave completed work showing as open.

## CI/CD
- CI: `.github/workflows/ci.yml` — lint → type-check → build
- Netlify: `netlify.toml` — keep `BUN_VERSION` in sync with CI
- Type-check: `bunx tsc --noEmit`
