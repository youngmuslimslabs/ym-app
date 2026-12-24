import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { updateSession } from './middleware'

vi.mock('@/lib/posthog/logger', () => ({ logger: { error: vi.fn() } }))
vi.mock('@/lib/posthog/server', () => ({ getPostHogServer: vi.fn() }))
vi.mock('@/lib/supabase/claim-user', () => ({ claimUserByEmail: vi.fn() }))
vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, { cookies }: {
    cookies: { setAll: (values: { name: string; value: string; options: object }[]) => void }
  }) => ({
    auth: {
      async getClaims() {
        cookies.setAll([
          { name: 'session', value: 'fresh', options: { path: '/', secure: true, sameSite: 'lax' } },
          { name: 'old-chunk', value: '', options: { path: '/', maxAge: 0 } },
        ])
        return { data: { claims: { sub: 'member', email: 'member@youngmuslims.com' } } }
      },
    },
  }),
}))

describe('signed-in login requests', () => {
  it('forwards refreshed cookies and deletions to the redirect destination', async () => {
    const response = await updateSession(new NextRequest('https://example.org/login/?next=/people/'))
    expect(response.headers.get('location')).toBe('https://example.org/people/')
    expect(response.cookies.get('session')).toMatchObject({
      value: 'fresh', path: '/', secure: true, sameSite: 'lax',
    })
    expect(response.cookies.get('old-chunk')).toMatchObject({ value: '', maxAge: 0 })
  })

  it('lets the sign-in action POST through', async () => {
    const response = await updateSession(new NextRequest('https://example.org/login/', { method: 'POST' }))
    expect(response.headers.get('location')).toBeNull()
    expect(response.cookies.get('session')?.value).toBe('fresh')
  })
})
