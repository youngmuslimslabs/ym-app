import { describe, it, expect, vi, beforeEach } from 'vitest'

const { signInWithIdToken, signOut } = vi.hoisted(() => ({
  signInWithIdToken: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { signInWithIdToken, signOut } }),
}))
vi.mock('@/lib/posthog/logger', () => ({ logger: { error: vi.fn() } }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

import { signInWithGoogle } from '../actions'

const user = (email: string) => ({ data: { user: { id: 'u1', email } }, error: null })

describe('signInWithGoogle', () => {
  beforeEach(() => vi.clearAllMocks())

  it('signs in on the server with the Google ID token and goes Home by default', async () => {
    signInWithIdToken.mockResolvedValue(user('zaid@youngmuslims.com'))

    const result = await signInWithGoogle('id-token', null)

    expect(signInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'id-token' })
    expect(result).toEqual({ success: true, destination: '/home/' })
  })

  it('returns to a safe ?next= page', async () => {
    signInWithIdToken.mockResolvedValue(user('zaid@youngmuslims.com'))
    expect(await signInWithGoogle('t', '/people/?q=a')).toEqual({
      success: true,
      destination: '/people/?q=a',
    })
  })

  it('ignores an off-site ?next=', async () => {
    signInWithIdToken.mockResolvedValue(user('zaid@youngmuslims.com'))
    expect(await signInWithGoogle('t', '//evil.example')).toEqual({
      success: true,
      destination: '/home/',
    })
  })

  it('reports a rejected token instead of failing silently', async () => {
    signInWithIdToken.mockResolvedValue({ data: { user: null }, error: { message: 'Invalid token' } })
    expect(await signInWithGoogle('bad', null)).toEqual({ success: false, error: 'Invalid token' })
  })

  it('signs out a verified account from another domain', async () => {
    signInWithIdToken.mockResolvedValue(user('someone@gmail.com'))

    const result = await signInWithGoogle('t', null)

    expect(signOut).toHaveBeenCalled()
    expect(result.success).toBe(false)
  })
})
