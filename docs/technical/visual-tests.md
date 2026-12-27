# Visual tests

Visual tests compare a page with a stored screenshot, called a baseline. They catch a change in font, spacing or colour that nobody intended.

- Tests: `e2e/visual.spec.ts`
- Baselines: `e2e/__screenshots__/`
- They run in the `e2e` job of CI, with the other Playwright tests.

## Why they run in CI only

Text renders differently on macOS, Windows and Linux. The baselines come from the CI machine (Linux), so the tests are skipped on other systems. Set `VISUAL_ANY_OS=1` to run them locally anyway. They will then fail against the Linux baselines, which is expected.

## When a visual test fails

1. Open the failed CI run and download the `playwright-test-results` artifact.
2. Each failed test has three pictures: expected, actual and diff.
3. If the change is a mistake, fix the code.
4. If the change is intended, make new baselines (below).

## Make new baselines

1. Push your branch.
2. Run the CI workflow by hand on your branch, with `update_snapshots` on:

   ```bash
   gh workflow run ci.yml --ref <your-branch> -f update_snapshots=true
   ```

3. When the run is done, download the artifact into the baseline folder:

   ```bash
   gh run download <run-id> -n visual-baselines -D e2e/__screenshots__
   ```

4. Look at each changed picture. Commit only the changes that you intended.

## How strict the comparison is

A test fails when more than 50 pixels differ. This is strict on purpose: text covers few pixels, so a looser limit lets a font change pass.

One limit remains. A very small colour shift on a large area, such as white to warm white, is under the per-pixel threshold and does not fail the test. Check token changes with the contrast table in `brand-tokens.md` and by eye.

## Rules for a new visual test

- Use fixed data. Never show data that changes between runs, such as today's date or a live count.
- Block or mask third-party content, such as the Google sign-in button.
- Cover the phone width (390) and the desktop width (1440).
- Keep the number of screenshots small. Each one is a picture that somebody must review when the design changes.
