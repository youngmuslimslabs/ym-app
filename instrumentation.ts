import { analyticsPath, isTelemetryId, serverException } from './src/lib/posthog/privacy'
import { logs } from '@opentelemetry/api-logs'

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      const { loggerProvider } = await import('./src/lib/posthog/otel')
      logs.setGlobalLoggerProvider(loggerProvider)
    } catch { /* Telemetry must not prevent startup. */ }
  }
}

export const onRequestError = async (
  err: unknown,
  request: {
    path: string
    method: string
    headers: Record<string, string | string[] | undefined>
  },
  context: {
    routerKind: string
    routePath: string
    routeType: string
  }
) => {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      const { getPostHogServer } = await import('./src/lib/posthog/server')
      const session = request.headers['x-posthog-session-id']
      const distinct = request.headers['x-posthog-distinct-id']
      const safe = serverException(err)
      const route = context.routePath.replace(/^\/\(app\)/, '').replace(/\/page$/, '') || '/'
      try {
        const { logger } = await import('./src/lib/posthog/logger')
        await logger.error('request_failed', {
          distinctId: isTelemetryId(distinct) ? distinct : undefined,
          sessionId: isTelemetryId(session) ? session : undefined,
          attrs: { path: analyticsPath(request.path), error_type: safe.name, route_type: context.routeType },
        })
      } catch { /* Keep exception reporting independent of log delivery. */ }
      await getPostHogServer().captureExceptionImmediate(safe, isTelemetryId(distinct) ? distinct : 'server', {
        ...(isTelemetryId(session) && { $session_id: session }),
        $current_url: analyticsPath(request.path),
        route_path: analyticsPath(route),
        route_type: context.routeType,
      })
    } catch { /* Telemetry must not mask the original exception. */ }
  }
}
