import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright configuration for E2E testing
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  // Test directory
  testDir: './e2e',

  // Run tests in parallel
  fullyParallel: true,

  // Fail the build on CI if you accidentally left test.only in the source code
  forbidOnly: !!process.env.CI,

  // Retry on CI only
  retries: process.env.CI ? 2 : 0,

  // Opt out of parallel tests on CI
  workers: process.env.CI ? 1 : undefined,

  // Reporter to use
  reporter: process.env.CI ? 'github' : 'html',

  // Visual tests (e2e/visual.spec.ts): one baseline for each screenshot, with no
  // browser or OS in the file name. Baselines are made on Linux in CI.
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  expect: {
    toHaveScreenshot: {
      // Stops CSS animations and hides the text caret, so two runs give the
      // same picture.
      animations: 'disabled',
      caret: 'hide',
      // Strict on purpose. An allowance of 1% of the pixels let a change of
      // font and background colour pass, because text covers few pixels.
      // 50 pixels allows for anti-aliasing noise only.
      maxDiffPixels: 50,
      // How different one pixel must be to count (0 to 1, default 0.2).
      threshold: 0.1,
    },
  },

  // Shared settings for all projects
  use: {
    // Base URL to use in actions like `await page.goto('/')`
    baseURL: 'http://localhost:3000',

    // Collect trace when retrying the failed test
    trace: 'on-first-retry',

    // Screenshot on failure
    screenshot: 'only-on-failure',
  },

  // Configure projects for major browsers
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    // Uncomment to add more browsers:
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },
    // {
    //   name: 'webkit',
    //   use: { ...devices['Desktop Safari'] },
    // },
  ],

  // CI=1: build then start (production parity, self-contained — works whether
  //   or not a fresh `.next` exists, so local `CI=1 bun run test:e2e` does not
  //   require a manual prebuild).
  // Local: dev server, fast feedback.
  webServer: {
    command: process.env.CI ? 'bun run build && bun run start' : 'bun run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    // Build can take ~30s; keep generous for cold CI caches.
    timeout: 180 * 1000,
  },
})
