import { readFileSync } from 'node:fs'
import { renderFundraisingHtml } from '../src/lib/fundraising/markup'

import { test, expect } from '@playwright/test'

// This test serves the exact dashboard document in synthetic demo mode.
// It never signs in to, reads, or writes the production Supabase/Sheets systems.
const dashboard = renderFundraisingHtml(readFileSync('src/lib/fundraising/views/dashboard.html', 'utf8'), false)

for (const width of [375, 393, 430, 1280]) {
  test(`fundraising recap at ${width}px: responsive and dismissed for the day`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 500 ? 812 : 850 })
    await page.route('**/fundraising/', route => route.fulfill({
      status: 200, contentType: 'text/html; charset=utf-8', body: dashboard,
    }))
    await page.goto('/fundraising/')
    const dialog = page.getByRole('dialog', { name: 'While you were away' })
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('#recapRaised')).toHaveText('+$2,350')
    await expect(dialog.locator('#recapCount')).toHaveText('18')
    const dimensions = await dialog.evaluate(node => {
      const content = node.querySelector('.recap-content')!
      const sections = node.querySelector('.recap-sections')!
      return {
        dialogWidth: node.getBoundingClientRect().width,
        dialogHeight: node.getBoundingClientRect().height,
        viewportHeight: window.innerHeight,
        contentWidth: content.clientWidth,
        contentScrollWidth: content.scrollWidth,
        columns: getComputedStyle(sections).gridTemplateColumns.split(' ').length,
        documentWidth: document.documentElement.scrollWidth,
      }
    })
    expect(dimensions.dialogWidth).toBeLessThanOrEqual(width)
    expect(dimensions.dialogHeight).toBeLessThanOrEqual(dimensions.viewportHeight)
    expect(dimensions.contentScrollWidth).toBeLessThanOrEqual(dimensions.contentWidth + 1)
    expect(dimensions.documentWidth).toBeLessThanOrEqual(width + 1)
    expect(dimensions.columns).toBe(width < 500 ? 1 : 2)
    await dialog.getByRole('button', { name: 'Continue to dashboard' }).click()
    await expect(dialog).not.toBeVisible()
    await expect(page.locator('#regionTitle')).toHaveText('New York East')
    await expect(page.locator('#regionRows > li')).toHaveCount(8)
    await expect(page.locator('#regionRows .own')).toContainText('Shelter Rock')
    await expect(page.locator('#regionRows .own')).toContainText('Your NN')
    await expect(page.locator('#regionRows li').last()).toContainText('$0')
    await expect(page.getByRole('heading', { name: 'National NN rankings' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'National SR rankings' })).toBeVisible()
    await expect(page.getByText('Payment channels', { exact: true })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1)
    await page.evaluate(() => document.fonts.ready)
    const scoresFit = () => page.evaluate(() => {
      const fits = (id: string) => {
        const element = document.getElementById(id)!
        const range = document.createRange()
        range.selectNodeContents(element)
        return range.getBoundingClientRect().width <= element.parentElement!.clientWidth + 1
      }
      return fits('total') && fits('percent')
    })
    await expect.poll(scoresFit).toBe(true)
    await expect(page.locator('#total')).toHaveCSS('font-family', /Boldonse/)
    await expect(page.getByRole('heading', { name: 'National NN rankings' })).toHaveCSS('font-family', /Figtree/)
    await page.reload()
    await expect(dialog).not.toBeVisible()
    await page.getByRole('button', { name: 'Daily recap', exact: true }).click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    await expect(page.getByRole('link', { name: /Back to YM/ })).toHaveAttribute('href','/home')
    await expect(page.locator('#hero [role=progressbar]')).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Simulate $500', exact: true })).not.toBeVisible()
    await page.locator('#debugMenu summary').click()
    await page.getByRole('button', { name: 'Simulate $500', exact: true }).click()
    await expect(page.locator('#debugMenu')).not.toHaveAttribute('open','')
    await expect(page.locator('#total')).toHaveText('$33,000.00')
    await expect(page.locator('#regionTotal')).toHaveText('$10,700')
    await expect(page.locator('#regionRows .own .region-amount')).toHaveText('$8,100')
    await expect(page.locator('#nnPodium .first .rank-name')).toHaveText('Shelter Rock')
    await expect.poll(scoresFit).toBe(true)
  })
}

test('a failed live recap does not interrupt the scoreboard and can be retried', async ({ page }) => {
  const live = renderFundraisingHtml(readFileSync('src/lib/fundraising/views/dashboard.html', 'utf8'), true)
  let unavailable = true
  await page.route('**/fundraising/', route => route.fulfill({
    status: 200, contentType: 'text/html; charset=utf-8', body: live,
  }))
  await page.route('**/api/fundraising/summary/', route => route.fulfill({
    json: { ok: true, data: {
      total: 500, goal: 1000, progress: .5, channels: [], nn: [], subregions: [], count: 1,
      unassignedNN: 500, unassignedSR: 500, updatedAt: '2026-12-30T12:00:00Z',
    } },
  }))
  await page.route('**/api/fundraising/recap/', route => {
    if (unavailable) return route.fulfill({ status: 502, json: { ok: false, message: 'Unavailable' } })
    return route.fulfill({ json: { ok: true, data: {
      start: '2026-12-29T12:00:00Z', end: '2026-12-30T12:00:00Z', raised: 500,
      count: 1, goal: 1000, currentTotal: 500, previousTotal: 0, undatedCount: 0,
      unassignedNN: 500, unassignedSR: 500, nn: [], subregions: [], nnOmitted: 0, srOmitted: 0,
    } } })
  })
  const auto = page.waitForResponse(response => response.url().endsWith('/api/fundraising/recap/'))
  await page.goto('/fundraising/')
  await auto
  await expect(page.locator('#total')).toHaveText('$500.00')
  const dialog = page.getByRole('dialog', { name: 'While you were away' })
  await expect(dialog).not.toBeVisible()
  await page.getByRole('button', { name: 'Daily recap', exact: true }).click()
  await expect(dialog.getByText('Daily recap is unavailable.', { exact: false })).toBeVisible()
  unavailable = false
  await dialog.getByRole('button', { name: 'Try again' }).click()
  await expect(dialog.locator('#recapRaised')).toHaveText('+$500')
  await expect(dialog.locator('#recapNotes')).toContainText('Unassigned in this period')
  await dialog.getByRole('button', { name: 'Continue to dashboard' }).click()
  await expect(dialog).not.toBeVisible()
})
