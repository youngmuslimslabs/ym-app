// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mock = vi.hoisted(() => ({
  createClient: vi.fn(),
  demo: vi.fn(() => false),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: mock.createClient }))
vi.mock('@/lib/fundraising/config', () => ({ isFundraisingDemo: mock.demo }))

import { getFundraisingViewer } from './viewer'

function fixture(options: { email?: string | null; membership?: unknown; membershipError?: boolean; rosterError?: boolean } = {}) {
  const getUser = vi.fn(async () => ({
    data: { user: options.email === null ? null : { id: 'auth-member', email: options.email ?? 'member@youngmuslims.com' } }, error: null,
  }))
  const query = vi.fn((table: string) => {
    const value = table === 'users' ? { data: { id: 'member-id' }, error: null }
      : table === 'memberships' ? { data: options.membership ?? null, error: options.membershipError ? { message: 'failed' } : null }
      : { data: [{ id: 'nn-j', name: 'Jamaica' }, { id: 'nn-s', name: 'Shelter Rock' }], error: options.rosterError ? { message: 'failed' } : null }
    const chain = {
      select: vi.fn(() => chain), eq: vi.fn(() => chain),
      maybeSingle: vi.fn(async () => value),
      then: (resolve: (result: typeof value) => unknown) => Promise.resolve(value).then(resolve),
    }
    return chain
  })
  mock.createClient.mockResolvedValue({ auth: { getUser }, from: query })
  return { query }
}

beforeEach(() => {
  vi.resetAllMocks()
  mock.demo.mockReturnValue(false)
})
describe('fundraising viewer placement', () => {
  it('reuses the signed-in member’s active NN and its linked subregion', async () => {
    const { query } = fixture({ membership: {
      neighbor_nets: { id: 'nn-s', name: 'Shelter Rock', subregion_id: 'sr-1', subregions: { name: 'New York East' } },
      subregion_id: null, subregions: null,
    } })
    expect(await getFundraisingViewer()).toEqual({ allowed: true, viewer: {
      state: 'region', name: 'New York East', srId: 'sr-1', memberNN: 'Shelter Rock', memberNNId: 'nn-s', roster: [{ id: 'nn-j', name: 'Jamaica' }, { id: 'nn-s', name: 'Shelter Rock' }],
    } })
    expect(query.mock.results[1].value.eq.mock.calls).toEqual([['user_id', 'member-id'], ['status', 'active']])
    expect(query.mock.results[2].value.eq.mock.calls).toEqual([['subregion_id', 'sr-1'], ['is_active', true]])
  })
  it('supports direct SR membership, distinguishes missing and failed placement', async () => {
    fixture({ membership: { neighbor_nets: null, subregion_id: 'sr-2', subregions: { name: 'Houston' } } })
    expect(await getFundraisingViewer()).toMatchObject({ allowed: true, viewer: { state: 'region', name: 'Houston', memberNN: null, memberNNId: null, srId: 'sr-2' } })
    fixture()
    expect(await getFundraisingViewer()).toEqual({ allowed: true, viewer: { state: 'unassigned' } })
    fixture({ membershipError: true })
    expect(await getFundraisingViewer()).toEqual({ allowed: true, viewer: { state: 'unavailable' } })
  })
  it('denies guests and outside accounts; only isolated development demo bypasses authentication', async () => {
    const { query } = fixture({ email: null })
    expect(await getFundraisingViewer()).toEqual({ allowed: false, viewer: { state: 'guest' } })
    expect(query).not.toHaveBeenCalled()
    const outsider = fixture({ email: 'outside@example.test' })
    expect(await getFundraisingViewer()).toEqual({ allowed: false, viewer: { state: 'guest' } })
    expect(outsider.query).not.toHaveBeenCalled()
    mock.demo.mockReturnValue(true)
    expect(await getFundraisingViewer()).toEqual({ allowed: true, viewer: { state: 'guest' } })
  })
})
