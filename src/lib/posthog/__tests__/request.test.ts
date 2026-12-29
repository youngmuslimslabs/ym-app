import { expect, it, vi } from 'vitest'
import { onRequestError } from '../../../../instrumentation'

const send = vi.hoisted(() => vi.fn())
vi.mock('../server', () => ({ getPostHogServer: () => ({ captureExceptionImmediate: send }) }))

it('omits private paths, headers, causes and messages from server exceptions', async () => {
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  try {
    await onRequestError(new TypeError('private@example.org', { cause: 'private' }), {
      path: '/people/private-id?back=%2Fpeople%3Fq%3Dprivate', method: 'GET',
      headers: { 'x-posthog-distinct-id': 'private', 'x-posthog-session-id': 'private' },
    }, { routerKind: 'App Router', routePath: '/people/[id]', routeType: 'render' })
    const [error, distinct, properties] = send.mock.calls[0]
    expect(error.message).toBe('TypeError')
    expect(error.cause).toBeUndefined()
    expect(distinct).toBe('server')
    expect(properties.$current_url).toBe('/people/[id]')
    expect(JSON.stringify(properties)).not.toContain('private')
  } finally {
    vi.unstubAllEnvs()
  }
})
