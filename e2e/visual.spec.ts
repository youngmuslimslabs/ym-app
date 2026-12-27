import { test, expect } from '@playwright/test'

/**
 * Visual regression tests.
 *
 * Each test compares a page with a stored screenshot (a "baseline") in
 * e2e/__screenshots__/. A font, spacing or colour change that nobody intended
 * fails the test.
 *
 * Baselines come from the CI machine (Linux), because text renders differently
 * on each operating system. So these tests run in CI only. To make or refresh a
 * baseline after an intended visual change, see docs/technical/visual-tests.md.
 *
 * Rules for a new visual test:
 * - Use fixed data. Never show data that changes between runs.
 * - Block or mask third-party content (it changes without notice).
 * - Cover the phone width (390) and the desktop width (1440).
 */

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
] as const

test.skip(
  process.platform !== 'linux' && !process.env.VISUAL_ANY_OS,
  'Baselines are made on Linux (CI). Set VISUAL_ANY_OS=1 to run on another OS.',
)

for (const viewport of VIEWPORTS) {
  test.describe(`login at ${viewport.name} width`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('matches the baseline', async ({ page }) => {
      // The Google button is third-party content. Block its script so the page
      // does not depend on the network, and mask the place where it renders.
      await page.route('https://accounts.google.com/**', (route) => route.abort())

      await page.goto('/login')
      await expect(page.getByRole('heading', { name: /welcome to.*young muslims/i })).toBeVisible()
      await page.evaluate(() => document.fonts.ready)

      await expect(page).toHaveScreenshot(`login-${viewport.name}.png`, {
        mask: [page.locator('#google-signin-button')],
      })
    })
  })
}
