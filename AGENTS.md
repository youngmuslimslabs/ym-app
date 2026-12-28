# YM App: rules for coding agents

The rules of this repo are in [`CLAUDE.md`](CLAUDE.md). Read that file first and follow it. It applies to each coding agent, whatever its name.

This file is only a pointer, so that the rules live in one place. Do not copy rules into it.

Also read:

- [`DESIGN.md`](DESIGN.md): the look and the design rules, before any UI work.
- `.agents/skills/`: the project skills (`ym-design`, `ym-testing`, `ym-ui-testing`, `ym-db-changes`, `ym-code-review`, `ym-release-verification`).
- [`docs/project-todos.md`](docs/project-todos.md): what is left to do.

Two rules that cause the most harm when missed:

- The Supabase project `todqvyzdvpnwuuonxwch` is production, although its dashboard name says "dev". Do not use it as a test database.
- A merge to `main` deploys to the live site.
