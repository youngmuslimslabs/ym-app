// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mock = vi.hoisted(() => ({
  createClient: vi.fn(),
  demo: vi.fn(() => false),
  load: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: mock.createClient }))
vi.mock('@/lib/fundraising/config', () => ({
  isFundraisingDemo: mock.demo,
  fundraisingConfig: () => ({ enabled: true, demo: mock.demo() }),
}))
vi.mock('@/lib/fundraising/database', () => ({ loadFundraisingDatabase: mock.load }))

import { fundraisingDocument } from './document'
import { GET as summary } from '@/app/api/fundraising/summary/route'
import { GET as recap } from '@/app/api/fundraising/recap/route'

const req = (path: string) => new Request('https://ym.example' + path)
function signIn(email: string | null, failed = false) {
  const chain = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(async () => ({data: null, error: null})) }
  chain.select.mockReturnValue(chain)
  chain.eq.mockReturnValue(chain)
  mock.createClient.mockResolvedValue({
    auth: { getUser: vi.fn(async () => ({data: {user: email ? {email, id:'auth-member'} : null},error:failed ? new Error('Unauthorized') : null})) },
    from: vi.fn(() => chain),
  })
}
beforeEach(() => {
  vi.resetAllMocks()
  mock.demo.mockReturnValue(false)
})
describe('fundraising member-only routes', () => {
  it.each([null, 'external@example.test', 'member@youngmuslims.com.evil.test'])('denies unauthenticated or non-YM identity: %s', async email => {
    signIn(email)
    const page = await fundraisingDocument(req('/fundraising/'))
    expect(page.status).toBe(303)
    expect(page.headers.get('location')).toContain('/login')
    expect((await summary(req('/api/fundraising/summary/'))).status).toBe(401)
    expect((await recap(req('/api/fundraising/recap/'))).status).toBe(401)
    expect(mock.load).not.toHaveBeenCalled()
  })
  it('fails closed on expired or invalid authentication', async () => {
    signIn('member@youngmuslims.com', true)
    expect((await fundraisingDocument(req('/fundraising/'))).status).toBe(303)
    expect((await summary(req('/api/fundraising/summary/'))).status).toBe(401)
    expect((await recap(req('/api/fundraising/recap/'))).status).toBe(401)
    expect(mock.load).not.toHaveBeenCalled()
  })
  it('serves the real dashboard and authorized national data to a signed-in unassigned YM member', async () => {
    signIn('member@youngmuslims.com')
    mock.load.mockResolvedValue({total: 500,nn:[],subregions:[],regionalStandings:[]})
    const response=await fundraisingDocument(req('/fundraising/'))
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.text()).toContain('const actualApp = true;')
    const data=await summary(req('/api/fundraising/summary/'))
    expect(data.status).toBe(200)
    expect((await data.json()).data.personalRegion).toEqual({state:'unassigned'})
  })
  it('allows a development-only demo without live data access', async () => {
    mock.demo.mockReturnValue(true)
    const response=await fundraisingDocument(req('/fundraising/'))
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('const actualApp = false;')
    expect((await summary(req('/api/fundraising/summary/'))).status).toBe(503)
    expect((await recap(req('/api/fundraising/recap/'))).status).toBe(503)
    expect(mock.load).not.toHaveBeenCalled()
  })
})
