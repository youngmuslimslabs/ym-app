import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { updateSession } from './middleware'
import { unverifiedJwtSub } from './session-sub'

vi.mock('@/lib/posthog/logger', () => ({ logger: { error: vi.fn() } }))
const capture = vi.hoisted(() => vi.fn())
vi.mock('@/lib/posthog/server', () => ({ getPostHogServer: () => ({ capture, flush: vi.fn() }) }))
vi.mock('@/lib/supabase/claim-user', () => ({ claimUserByEmail: vi.fn(async () => ({ claimed: false })) }))

const jwtFor = (sub: string) =>
  `h.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.s`

// What the mocked Supabase client does in each test.
const state = {
  sessionToken: null as string | null,
  sessionError: null as { status: number; message: string } | null,
  claimsSub: 'member',
  onboarded: {} as Record<string, boolean>,
  events: [] as string[],
}

vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, { cookies }: {
    cookies: { setAll: (values: { name: string; value: string; options: object }[]) => void }
  }) => ({
    auth: {
      async getSession() {
        if (state.sessionError) return { data: { session: null }, error: state.sessionError }
        return { data: { session: state.sessionToken ? { access_token: state.sessionToken } : null } }
      },
      async getClaims() {
        state.events.push('claims:start')
        // A real auth check is a network call. Let other work start first.
        await new Promise((resolve) => setTimeout(resolve, 5))
        cookies.setAll([
          { name: 'session', value: 'fresh', options: { path: '/', secure: true, sameSite: 'lax' } },
          { name: 'old-chunk', value: '', options: { path: '/', maxAge: 0 } },
        ])
        state.events.push('claims:end')
        return { data: { claims: { sub: state.claimsSub, email: 'member@youngmuslims.com' } } }
      },
    },
    from: () => ({
      select: () => ({
        eq: (_column: string, authId: string) => ({
          async maybeSingle() {
            state.events.push(`lookup:${authId}`)
            return {
              data: authId in state.onboarded
                ? { onboarding_completed_at: state.onboarded[authId] ? '2026-01-01' : null }
                : null,
              error: null,
            }
          },
        }),
      }),
    }),
  }),
}))

beforeEach(() => {
  state.sessionToken = null
  state.sessionError = null
  state.claimsSub = 'member'
  state.onboarded = {}
  state.events = []
})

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

  it('does not look up onboarding for a login page', async () => {
    state.sessionToken = jwtFor('member')
    await updateSession(new NextRequest('https://example.org/login/?error=session_expired'))
    expect(state.events.filter((e) => e.startsWith('lookup'))).toEqual([])
  })
})

describe('onboarding lookup', () => {
  it('starts with the auth check, and runs one time', async () => {
    state.sessionToken = jwtFor('member')
    state.onboarded = { member: true }
    const response = await updateSession(new NextRequest('https://example.org/people/'))
    expect(response.headers.get('location')).toBeNull()
    expect(state.events).toEqual(['lookup:member', 'claims:start', 'claims:end'])
  })

  it('sends a member with no onboarding to /onboarding/', async () => {
    state.sessionToken = jwtFor('member')
    state.onboarded = { member: false }
    const response = await updateSession(new NextRequest('https://example.org/people/'))
    expect(response.headers.get('location')).toBe('https://example.org/onboarding/')
  })

  it('does not use a lookup for a different id than the auth check gives', async () => {
    // The cookie names an onboarded member. The auth check gives a different one.
    state.sessionToken = jwtFor('other')
    state.onboarded = { other: true, member: false }
    const response = await updateSession(new NextRequest('https://example.org/people/'))
    expect(response.headers.get('location')).toBe('https://example.org/onboarding/')
    expect(state.events).toContain('lookup:member')
  })

  it('does the lookup after the auth check when the cookie has no readable id', async () => {
    state.sessionToken = 'not-a-jwt'
    state.onboarded = { member: true }
    const response = await updateSession(new NextRequest('https://example.org/people/'))
    expect(response.headers.get('location')).toBeNull()
    expect(state.events).toEqual(['claims:start', 'claims:end', 'lookup:member'])
  })
})

describe('session errors and prefetch', () => {
  it('sends a member whose session cannot be refreshed to the session-ended notice', async () => {
    state.sessionError = { status: 400, message: 'Invalid Refresh Token' }
    const response = await updateSession(new NextRequest('https://example.org/people/'))
    const location = new URL(response.headers.get('location')!)
    expect(location.pathname).toBe('/login/')
    expect(location.searchParams.get('error')).toBe('session_expired')
    // No second auth call, and no lookup.
    expect(state.events).toEqual([])
  })

  it('does not look up onboarding for a link prefetch', async () => {
    state.sessionToken = jwtFor('member')
    state.onboarded = { member: false }
    const response = await updateSession(
      new NextRequest('https://example.org/people/', { headers: { 'next-router-prefetch': '1' } }),
    )
    expect(response.headers.get('location')).toBeNull()
    expect(state.events).toEqual(['claims:start', 'claims:end'])
  })
})

describe('unverifiedJwtSub', () => {
  it('reads the sub of a token', () => {
    expect(unverifiedJwtSub(jwtFor('abc'))).toBe('abc')
  })

  it('gives null for a missing or malformed token', () => {
    expect(unverifiedJwtSub(null)).toBeNull()
    expect(unverifiedJwtSub('')).toBeNull()
    expect(unverifiedJwtSub('a.b.c')).toBeNull()
    expect(unverifiedJwtSub(`h.${Buffer.from('{"sub":7}').toString('base64url')}.s`)).toBeNull()
  })
})

it('keeps private request and error details out of middleware telemetry', async () => {
  const { logger } = await import('@/lib/posthog/logger')
  state.sessionError = { status: 500, message: 'private@example.org' }
  await updateSession(new NextRequest('https://example.org/people/private-id/?q=private'))
  expect(capture).toHaveBeenCalledWith(expect.objectContaining({ event: 'middleware_auth_error' }))
  expect(logger.error).toHaveBeenCalled()
  expect(JSON.stringify([capture.mock.calls, vi.mocked(logger.error).mock.calls])).not.toContain('private')
})
