---
name: ym-design
description: Build, change or review any YM screen, component or style so it matches the Young Muslims design system and does not look machine-made. Use before writing UI code, when a screen looks generic, and before a UI pull request merges. Also use to make a one-off page or tool in the YM look.
---

# YM design

Read `DESIGN.md` at the repo root first. It is the look and the rules. This skill
is the method for work in this repo. `docs/technical/brand-tokens.md` names the
components, and `/design` in the app shows them live.

The brand kit and this guide are the authority. When a request conflicts with
them, do not follow in silence and do not refuse in silence: name the rule, ask,
and record the answer in `DESIGN.md` under "Decided exceptions".

## Before you write code

1. Say in one line what the screen is for, and the one main action on it.
2. List its states: loading, empty (for each cause), error, offline, success.
   A screen with data and no drawn states is not done.
3. Search for a component that does the job. Extend it with a prop or a variant
   before you make a new one. Start with:
   - Title and groups: `PageHeader`, `PageSection`. Large dark header: `DarkHeader`
     (Home and a conference schedule only).
   - Lists: `RowList` and `ListRow`. Give a list `data-rise` if it is not a `RowList`.
   - States: `StateMessage` (`kind="empty"` or `kind="error"`), `Skeleton`,
     and the whole-screen states in `layout/screen-states.tsx`.
   - Actions: `Button` (one `default` on a screen), `Dialog` for a question,
     `Sheet` for a task on a phone, `toast` from `sonner` for a result.
   - Feedback: `ChangingLabel`, `SwapIcon`, `Tip` for a control that is only an icon.
   - Icons: `Icon` with a Lucide icon. Navigation: `PRIMARY_NAV`.
4. Design the phone layout at 390 px first. Then widen.

## Rules that reviews catch most

- Tokens only: `bg-primary`, `text-muted-foreground`, `border-border`. No hex in
  a component and no Tailwind palette colour.
- Square corners, no shadow on a surface, no gradient outside `DarkHeader`.
- One filled button on a screen. Red only for a destructive action or an error.
- Sentence case. A button starts with a verb. No upper case label with wide
  spacing above a heading. No em dash in interface text.
- No icon in a tinted circle, no emoji, no icon above each heading.
- A table only on desktop and only for data that people sort. A phone gets rows.
- Text contrast 4.5 or more. Compute it for text on a tint or on a shape.
- Each control: hover, focus ring, pressed, disabled with muted colours.
- Motion only with a purpose that you can name in one word (feedback, state,
  origin, continuity). Use the classes under "Motion pass" in `globals.css`.
  Add `prefers-reduced-motion` handling for anything new.
- An empty state and a failed load never look the same.
- Real content only: no invented names, numbers or reviews in a shipped screen.

## Signs of a machine-made screen

Stop and redo the part if you see one: three equal cards in a row, a hero number
that counts up, a fade on scroll, a small label above each heading, everything
centred, a greeting with a subtitle that repeats the page, filler copy that fits
any product, a purple or neon accent.

## Check before you say it is done

- Look at the real render, not the code: 375, 393, 430 and 1280 px. No sideways
  scroll. Use the `ym-ui-testing` skill for a signed-in journey.
- Click through each state that you can reach. Say which states you did not see.
- Keyboard: reach each control, and see the focus ring.
- `bunx tsc --noEmit`, `bun run lint`, `bunx vitest run`.
- If you added a shared component or a token, add it to `/design`
  (`src/components/design/DesignKit.tsx`) and to `docs/technical/brand-tokens.md`.
- If a decision changed a rule, change `DESIGN.md` in the same pull request.

## A review of someone else's screen

Give a verdict first: blocked, approve with changes, or ship. Then at most three
priorities, each with the cost to the member and the exact fix. Cite the rule in
`DESIGN.md`. Do not invent findings: if the screen is right, say so.

## A page outside this repo

For a one-off page or tool, `DESIGN.md` is enough. Copy its "Starter tokens"
block, follow "Layout patterns" and "Words", and run "A check before you ship".
