// @vitest-environment node
import { createServer } from 'node:http'
import { once } from 'node:events'
import { expect, it, vi } from 'vitest'

it('delivers an authenticated log before the request finishes', async () => {
  let received = false
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const record = JSON.parse(body).resourceLogs[0].scopeLogs[0].logRecords[0]
    received = request.url === '/i/v1/logs' &&
      request.headers.authorization === 'Bearer phc_test' &&
      record.body.stringValue === 'request_failed' &&
      record.severityText === 'ERROR' &&
      record.attributes.some((attr: { key: string }) => attr.key === 'sessionId')
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end('{}')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing test port')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_HOST', 'http://127.0.0.1:' + address.port)
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test')
    const { logger } = await import('../logger')
    await logger.error('request_failed', { sessionId: '12345678-1234-4234-8234-123456789abc' })
    expect(received).toBe(true)
  } finally {
    server.close()
    vi.unstubAllEnvs()
  }
})
