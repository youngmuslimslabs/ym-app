import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  userRow: null as { id: string } | null,
  rpc: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`REDIRECT ${to}`)
  }),
}))

vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: <T,>(fn: T) => fn }))
vi.mock('next/navigation', () => ({ redirect: h.redirect }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc: h.rpc }) }))
vi.mock('@/lib/supabase/current-user', () => ({ getCurrentUserRow: async () => h.userRow }))

import { requireAdmin } from './data'

describe('requireAdmin', () => {
  beforeEach(() => {
    h.userRow = { id: 'u1' }
    h.rpc.mockReset()
    h.redirect.mockClear()
  })

  it('returns the user id for an admin', async () => {
    h.rpc.mockResolvedValue({ data: true, error: null })
    await expect(requireAdmin()).resolves.toBe('u1')
    expect(h.redirect).not.toHaveBeenCalled()
  })

  it('sends a member who is not an admin to the no-access page', async () => {
    h.rpc.mockResolvedValue({ data: false, error: null })
    await expect(requireAdmin()).rejects.toThrow('REDIRECT /no-access/')
  })

  it('sends a visitor with no user row to Home', async () => {
    h.userRow = null
    h.rpc.mockResolvedValue({ data: null, error: null })
    await expect(requireAdmin()).rejects.toThrow('REDIRECT /home/')
  })

  it('throws when the admin check fails, and does not say "no access"', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'connection lost' } })
    await expect(requireAdmin()).rejects.toThrow('Admin check failed')
    expect(h.redirect).not.toHaveBeenCalled()
  })
})
