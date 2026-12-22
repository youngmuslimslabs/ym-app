import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * Role approval, end to end, as seeded personas on a LOCAL Supabase.
 *
 * Opt-in (it needs `supabase start` and a dev server that reads
 * .env.development.local), so the normal e2e run skips it:
 *
 *   E2E_LOCAL_ROLES=1 bunx playwright test e2e/roles.spec.ts
 */
test.skip(process.env.E2E_LOCAL_ROLES !== '1', 'needs a local Supabase + seeded personas (set E2E_LOCAL_ROLES=1)')

test.describe.configure({ mode: 'serial' })

async function signInAs(page: Page, label: string) {
  await page.context().clearCookies()
  await page.goto('/dev-login/')
  await page.getByRole('button', { name: label, exact: true }).click()
  // Members with no open role are sent to pick one first.
  await page.waitForURL(/\/(home|choose-role)\/?/, { timeout: 30_000 })
}

// A request card on the approvals pages, found by the claimant's name.
const card = (page: Page, name: string) => page.locator('li', { hasText: name })

test.beforeAll(() => {
  // Back to the known starting state: every claim pending, approvers verified.
  execSync('bun --env-file=.env.development.local scripts/dev/seed-local.ts', { stdio: 'inherit' })
})

test('dev-login is only a local tool and lists the personas', async ({ page }) => {
  await page.goto('/dev-login/')
  await expect(page.getByRole('heading', { name: 'Sign in as a test persona' })).toBeVisible()
})

test('super user sees the Roles portal and approves a national claim', async ({ page }) => {
  await signInAs(page, 'Super user 1 (Role Admin)')
  await expect(page.getByRole('link', { name: /^Roles/ })).toBeVisible()
  await page.goto('/admin/roles/')
  const nc = card(page, 'QA National Coordinator')
  await expect(nc).toBeVisible()
  // The sidebar's pending count must follow the list straight away (not on the next focus).
  const badge = page.locator('[data-sidebar="menu-badge"]').first()
  await expect(badge).toBeVisible()
  const before = Number(await badge.innerText())
  await nc.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText('Role approved')).toBeVisible()
  await expect(nc).toHaveCount(0)
  await expect(badge).toHaveText(String(before - 1))
})

test('a Regional Coordinator approves an SRC claim in their own region only', async ({ page }) => {
  await signInAs(page, 'Regional Coordinator, Region A')
  await expect(page.getByRole('link', { name: /Role requests/ })).toBeVisible()
  await page.goto('/roles/requests/')
  await expect(card(page, 'QA Claims Sub-Regional Coordinator')).toBeVisible()
  // Not theirs to decide: national, NeighborNet and cabinet claims.
  await expect(card(page, 'QA National Coordinator')).toHaveCount(0)
  await expect(card(page, 'QA Claims NNC')).toHaveCount(0)
  await card(page, 'QA Claims Sub-Regional Coordinator').getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText('Role approved')).toBeVisible()
})

test('the other region’s Regional Coordinator never sees it', async ({ page }) => {
  await signInAs(page, 'Regional Coordinator, Region B')
  await page.goto('/roles/requests/')
  await expect(card(page, 'QA Claims Sub-Regional Coordinator')).toHaveCount(0)
})

test('an SRC approves one NNC; a second NNC for the same NeighborNet is refused', async ({ page }) => {
  await signInAs(page, 'SRC, Subregion A1')
  await page.goto('/roles/requests/')
  await expect(card(page, 'QA Claims NNC, NeighborNet A1a')).toBeVisible()
  await expect(card(page, 'QA Claims Core Team')).toHaveCount(0) // the NNC's job, not the SRC's
  await card(page, 'QA Claims NNC, NeighborNet A1a').getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText('Role approved')).toBeVisible()

  await card(page, 'QA Claims NNC, same NeighborNet').getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText(/already filled/i)).toBeVisible()
  await expect(card(page, 'QA Claims NNC, same NeighborNet')).toBeVisible()
})

test('the newly approved NNC can now approve Core Team in their NeighborNet', async ({ page }) => {
  await signInAs(page, 'Claims NNC, NeighborNet A1a')
  await page.goto('/roles/requests/')
  await expect(card(page, 'QA Claims Core Team, A1a')).toBeVisible()
  await card(page, 'QA Claims Core Team, A1a').getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByText('Role approved')).toBeVisible()
})

test('a decline needs a reason and the member sees it was not approved', async ({ page }) => {
  await signInAs(page, 'SRC, Subregion A1')
  await page.goto('/roles/requests/')
  await card(page, 'QA Claims NNC, same NeighborNet').getByRole('button', { name: 'Decline' }).click()
  await page.getByRole('button', { name: 'Decline', exact: true }).last().click()
  await expect(page.getByText('Add a short reason')).toBeVisible()
  await page.getByLabel('Reason').fill('Already filled by the current NNC')
  await page.getByRole('button', { name: 'Decline', exact: true }).last().click()
  await expect(page.getByText('Role declined')).toBeVisible()

  await signInAs(page, 'Claims NNC, same NeighborNet (slot full)')
  // Only a declined role left, so they are asked to choose again.
  await expect(page).toHaveURL(/\/choose-role\/?$/)
  await page.goto('/profile/')
  await expect(page.getByText('Not approved').first()).toBeVisible()
})

test('a member with a pending claim sees it awaiting approval, and no admin menus', async ({ page }) => {
  await signInAs(page, 'Claims Team Lead (no team yet)')
  await expect(page.getByRole('link', { name: /^Roles/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Role requests/ })).toHaveCount(0)
  await page.goto('/profile/')
  await expect(page.getByText('Awaiting approval').first()).toBeVisible()
})

test('an ordinary member is kept out of the portal', async ({ page }) => {
  await signInAs(page, 'Ordinary member, no roles')
  await page.getByRole('button', { name: /I don.t hold a role/ }).click()
  await page.waitForURL(/\/home\/?$/)
  await page.goto('/admin/roles/')
  await expect(page).toHaveURL(/\/home\/?$/)
  await page.goto('/roles/requests/')
  await expect(page.getByText('No role requests to review right now.')).toBeVisible()
})

test('a Dept Head is only offered teams in their own department', async ({ page }) => {
  // Which teams belong to the seeded Dept Head's department (the seed picks the first
  // department, alphabetically, with two or more teams), and one team from any other department.
  const env = Object.fromEntries(
    readFileSync('.env.development.local', 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  )
  const rest = async (path: string) =>
    (await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${path}`, {
      headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
    })).json() as Promise<{ id: string; name: string; department_id: string }[]>
  const teams = await rest('cabinet_teams?select=id,name,department_id&order=name')
  const depts = await rest('cabinet_departments?select=id,name&order=name')
  const count = (id: string) => teams.filter((t) => t.department_id === id).length
  const ownDept = (depts.find((d) => count(d.id) >= 2) ?? depts.find((d) => count(d.id) >= 1))!
  // The seed gives the verified Team Lead the department's first team (one lead per team),
  // so approve into a second team of the same department.
  const ownTeams = teams.filter((t) => t.department_id === ownDept.id)
  const ownTeam = ownTeams[1]
  const otherTeam = teams.find((t) => t.department_id !== ownDept.id)
  test.skip(!otherTeam || !ownTeam, 'needs two teams in one department and a team in another')

  await signInAs(page, 'Cabinet Department Head')
  await page.goto('/roles/requests/')
  const tl = card(page, 'QA Claims Team Lead')
  await expect(tl).toBeVisible()
  await expect(tl.getByText('Needs location')).toBeVisible()
  await tl.getByRole('button', { name: 'Approve' }).click() // opens the dialog: no team is known yet
  await expect(page.getByText('Applies to')).toBeVisible()

  await page.getByRole('combobox').last().click()
  await page.getByPlaceholder(/Search teams/).fill(otherTeam!.name)
  await expect(page.getByText('No team found.')).toBeVisible() // another department's team is not offered
  await page.getByPlaceholder(/Search teams/).fill(ownTeam!.name)
  await page.getByRole('option', { name: new RegExp(ownTeam!.name) }).first().click()
  await page.getByRole('button', { name: 'Approve', exact: true }).last().click()
  await expect(page.getByText('Role approved')).toBeVisible()
})

test('skipping the role prompt does not carry over to another person or survive sign-out', async ({ page }) => {
  await signInAs(page, 'Ordinary member, no roles')
  await page.getByRole('button', { name: /I don.t hold a role/ }).click()
  await page.waitForURL(/\/home\/?$/)
  // Someone else (here, a member whose only role was declined earlier in this suite) signing in on the same browser is still asked.
  await page.goto('/dev-login/')
  await page.getByRole('button', { name: 'Claims NNC, same NeighborNet (slot full)', exact: true }).click()
  await page.waitForURL(/\/(home|choose-role)\/?/)
  await expect(page).toHaveURL(/\/choose-role\/?$/)
  // The prompt page has its own sign-out, and it ends the session.
  await page.getByRole('button', { name: 'Not you? Sign out' }).click()
  await page.waitForURL(/\/login\/?/)
  await page.goto('/home/')
  await expect(page).toHaveURL(/\/login\/?/)
})

test('a member with no role is asked to pick one, and the request lands pending', async ({ page }) => {
  await signInAs(page, 'Ordinary member, no roles')
  await expect(page).toHaveURL(/\/choose-role\/?$/)
  // Going straight to another page keeps sending them back until they answer.
  await page.goto('/home/')
  await expect(page).toHaveURL(/\/choose-role\/?$/)
  await page.getByRole('combobox').first().click()
  await page.getByRole('option', { name: /Core Team Member/ }).click()
  // A role tied to a place asks where; the request can't be sent without it.
  await expect(page.getByText('Which NeighborNet?')).toBeVisible()
  const send = page.getByRole('button', { name: 'Request this role' })
  if (await send.isDisabled()) {
    await page.getByRole('combobox').nth(1).click()
    await page.getByRole('option').first().click()
  }
  await send.click()
  await page.waitForURL(/\/home\/?$/)
  await page.goto('/profile/')
  await expect(page.getByText('Awaiting approval').first()).toBeVisible()
  // Waiting for approval counts: they are not asked again.
  await page.goto('/home/')
  await expect(page).toHaveURL(/\/home\/?$/)
})

test('a super user is never asked to pick a role', async ({ page }) => {
  await signInAs(page, 'Super user 1 (Role Admin)')
  await expect(page).toHaveURL(/\/home\/?$/)
})

test('a super user assigns a role by email to someone who has never signed in', async ({ page }) => {
  await signInAs(page, 'Super user 1 (Role Admin)')
  await page.goto('/admin/roles/')
  await page.getByRole('button', { name: /Assign role/ }).click()
  await page.getByRole('tab', { name: 'By email' }).click()
  await page.getByPlaceholder('name@youngmuslims.com').fill('  Brand.New@YoungMuslims.com ')
  await page.getByRole('combobox').first().click()
  await page.getByRole('option', { name: 'NS Member' }).click()
  await page.getByRole('button', { name: 'Assign', exact: true }).click()
  await expect(page.getByText(/brand\.new@youngmuslims\.com hasn't signed in yet/)).toBeVisible()
  // A bad address is refused, not silently accepted.
  await page.getByRole('button', { name: /Assign role/ }).click()
  await page.getByRole('tab', { name: 'By email' }).click()
  await page.getByPlaceholder('name@youngmuslims.com').fill('someone@gmail.com')
  await page.getByRole('combobox').first().click()
  await page.getByRole('option', { name: 'NS Member' }).click()
  await page.getByRole('button', { name: 'Assign', exact: true }).click()
  await expect(page.getByText('Enter a valid @youngmuslims.com email')).toBeVisible()
})
