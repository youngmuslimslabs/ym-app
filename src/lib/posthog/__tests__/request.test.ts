import { expect, it, vi } from 'vitest'
import { onRequestError } from '../../../../instrumentation'

const log = vi.hoisted(() => vi.fn())
vi.mock('../logger', () => ({ logger: { error: log } }))
const send = vi.hoisted(() => vi.fn())
vi.mock('../server', () => ({ getPostHogServer: () => ({ captureExceptionImmediate: send }) }))

it('omits private paths, headers, causes and messages from server exceptions', async () => {
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  try {
    const source = new Error('private@example.org', { cause: 'private' })
    source.name = 'ChunkLoadError'
    source.stack = 'ChunkLoadError: private@example.org\n    at loadMember (/private/home/route.js:2:8)\n    at https://example.org/people/private.js?q=private:3:9'
    await onRequestError(source, {
      path: '/people/private-id?back=%2Fpeople%3Fq%3Dprivate', method: 'GET',
      headers: { 'x-posthog-distinct-id': 'private', 'x-posthog-session-id': 'private' },
    }, { routerKind: 'App Router', routePath: '/(app)/people/[id]/page', routeType: 'render' })
    expect(log).toHaveBeenCalledWith('request_failed', expect.objectContaining({
      attrs: { path: '/people/[id]', error_type: 'ChunkLoadError', route_type: 'render' },
    }))
    expect(JSON.stringify(log.mock.calls)).not.toContain('private')
    const [error, distinct, properties] = send.mock.calls[0]
    expect(error.message).toBe('ChunkLoadError')
    expect(error.stack).toContain('at loadMember (/app/route.js:2:8)')
    expect(error.stack).not.toContain('private')
    expect(properties.route_path).toBe('/people/[id]')
    expect(error.cause).toBeUndefined()
    expect(distinct).toBe('server')
    expect(properties.$current_url).toBe('/people/[id]')
    expect(JSON.stringify(properties)).not.toContain('private')
  } finally {
    vi.unstubAllEnvs()
  }
})
