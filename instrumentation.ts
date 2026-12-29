import { analyticsPath, errorClass, isTelemetryId } from './src/lib/posthog/privacy'
import { logs } from '@opentelemetry/api-logs'

export function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    import('./src/lib/posthog/otel').then(({ loggerProvider }) => {
      logs.setGlobalLoggerProvider(loggerProvider)
    })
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
      // The original error can contain the request, stack, cause and user input.
      const name = errorClass(err instanceof Error ? err.name : undefined)
      const safe = new Error(name)
      safe.name = name
      await getPostHogServer().captureExceptionImmediate(safe, isTelemetryId(distinct) ? distinct : 'server', {
        ...(isTelemetryId(session) && { $session_id: session }),
        $current_url: analyticsPath(request.path),
        route_path: analyticsPath(context.routePath),
        route_type: context.routeType,
      })
    } catch { /* Telemetry must not mask the original exception. */ }
  }
}
