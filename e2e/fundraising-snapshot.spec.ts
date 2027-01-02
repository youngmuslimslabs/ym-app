import { readFileSync } from 'node:fs'
import { renderFundraisingHtml } from '../src/lib/fundraising/markup'
import { test, expect } from '@playwright/test'

const dashboard = renderFundraisingHtml(readFileSync('src/lib/fundraising/views/dashboard.html', 'utf8'), false)

for (const width of [375, 430, 768, 1280]) {
  test(`share snapshot at ${width}px: preview, download, and close`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 812 : 850 })
    await page.route('**/fundraising/', route => route.fulfill({
      status: 200, contentType: 'text/html; charset=utf-8', body: dashboard,
    }))
    await page.goto('/fundraising/')
    await page.getByRole('button', { name: 'Continue to dashboard' }).click()
    await page.getByRole('button', { name: 'Share snapshot', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Share snapshot' })
    const canvas = dialog.locator('canvas')
    const downloadButton = dialog.getByRole('button', { name: 'Download PNG' })
    await expect(canvas).toBeVisible()
    await expect(downloadButton).toBeEnabled()
    const dimensions = await dialog.evaluate(node => {
      const content = node.querySelector('.recap-content')!
      const image = node.querySelector('canvas')!
      return {
        width: node.getBoundingClientRect().width,
        height: node.getBoundingClientRect().height,
        scrollWidth: content.scrollWidth,
        contentWidth: content.clientWidth,
        imageWidth: image.width,
        imageHeight: image.height,
        viewportHeight: window.innerHeight,
      }
    })
    expect(dimensions.width).toBeLessThanOrEqual(width)
    expect(dimensions.height).toBeLessThanOrEqual(dimensions.viewportHeight)
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.contentWidth + 1)
    expect(dimensions.imageWidth).toBe(1080)
    expect(dimensions.imageHeight).toBeGreaterThan(1080)
    const downloaded = page.waitForEvent('download')
    await downloadButton.click()
    expect((await downloaded).suggestedFilename()).toMatch(/^YM-Fundraising-.*-DEMO\.png$/)
    await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(dialog).not.toBeVisible()
    await expect(page.locator('#total')).toHaveText('$32,500.00')
  })
}
