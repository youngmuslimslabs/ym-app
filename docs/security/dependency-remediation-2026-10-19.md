# Dependency remediation (#82), 2026-10-19

The pre-update lockfile reported 90 advisories, including 46 high. This change
reduces the full scan to **one high advisory**; the production-dependency scan
reports **no advisories**, and the critical threshold passes. No advisory is
suppressed and the existing CI audit policy is unchanged.

## Updated dependencies

- Next.js and eslint-config-next: 15.5.24 → 15.5.27.
- Vitest and its coverage provider are aligned at 4.1.12.
- Compatible fixes cover sharp 0.35.5, ws 8.21.0, undici 7.29.1, Vite 7.3.5,
  Rollup and other affected transitive packages in the lockfile.
- Pin PostCSS 8.5.23 through overrides because Next's exact nested 8.4.31 otherwise
  retains vulnerable source-map behavior. Pin postcss-selector-parser 7.1.6 because
  the Tailwind/PostCSS dependency ranges retain the affected older parser. The
  parser crosses a major version; the production CSS build and app tests were
  checked after that override. Do not remove either override without rescanning
  all nested versions.

## Remaining advisory

`braces@3.0.3` is affected by
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm): deeply
nested patterns can exhaust the stack. No fixed published version is available as
of this scan. It is retained through Tailwind's micromatch/chokidar build tooling
and eslint's glob tooling. `bun audit --prod` does not include it. Do not interpret
that dependency classification as a guarantee that every build environment is
safe for untrusted patterns. Keep build inputs controlled and track the upstream
fix; do not silence this finding or upgrade the entire styling framework solely
to make the report appear clean.

The security issue stays open: this unpatched advisory and the separate live
database/identity review from PR #106 still need follow-up. This dependency PR
does not apply migration 00026, change RLS or modify Workspace accounts.

## Validation

- All 375 app tests pass with Node 20, including the coverage run; no threshold or
  coverage exclusion was relaxed.
- Production build passes with Next 15.5.27, including CSS processing through the
  overridden PostCSS/parser chain. Existing Next/PostHog and lint warnings remain.
- TypeScript passes; lint has no errors (five existing warnings).
- Native sharp smoke check: PNG decode, resize and JPEG/WebP/PNG encode/metadata.
- Local-only WebSocket smoke check: connect, send, echo, receive and close.
- `bun install --frozen-lockfile` succeeds with Bun 1.2.21, the CI/Netlify version.
- Full advisory scan: one high, zero critical. Production dependency scan: zero.

These are local compatibility and advisory checks, not a hosted authenticated
acceptance test. Scanner results can change as new advisories are published.

## Update, 2026-12-16

Advisories published after the October scan made the critical CI audit fail again,
on `main` as well as on this branch. Two changes clear it:

- Next.js and eslint-config-next: 15.5.27 → 15.5.31. 15.5.28 fixes the critical
  image-optimization advisory
  ([GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw));
  15.5.31 also fixes later advisories, including a middleware authorization bypass
  ([GHSA-v3w4-h9c5-whmh](https://github.com/vercel/next.js/security/advisories/GHSA-v3w4-h9c5-whmh)).
- `cross-spawn` is pinned to 7.1.2 through overrides
  ([GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), Windows only).

The scan counts above are from October. The full scan now reports 26 advisories:
zero critical, 7 high. The high ones are in `dompurify`, `ws`, `undici` and
`launch-editor`. They do not block CI and are not fixed here.

Later the same day a critical Vite advisory was published
([GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)). Vite is
only used by the test runner here, but it fails the CI audit, so it is pinned to
7.3.8 through overrides.
