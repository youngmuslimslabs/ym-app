import type { BeforeSendFn, Properties } from 'posthog-js'

const pages = new Set([
  '/', '/login', '/home', '/onboarding', '/no-access', '/legal-lol', '/profile',
  '/people', '/conferences', '/admin', '/admin/conferences', '/design', '/docs', '/finance',
])

// Only return known constants. Unknown paths may themselves contain personal data.
export function analyticsPath(pathname: string) {
  const path = pathname.split(/[?#]/, 1)[0].replace(/\/$/, '') || '/'
  if (pages.has(path)) return path
  if (/^\/people\/[^/]+$/.test(path)) return '/people/[id]'
  if (/^\/conferences\/[^/]+$/.test(path)) return '/conferences/[conferenceId]'
  if (/^\/admin\/conferences\/[^/]+$/.test(path)) return '/admin/conferences/[conferenceId]'
  return '/unknown'
}

// Keep SDK identifiers and explicit app metrics. SDK defaults can include a
// previous URL, referrer, nested person properties and persisted campaign data.
const fields = new Set([
  'token', 'distinct_id', '$anon_distinct_id', '$device_id', '$user_id', '$session_id',
  '$window_id', '$pageview_id', '$prev_pageview_id', '$prev_pageview_duration',
  '$is_identified', '$process_person_profile', '$lib', '$lib_version', '$browser',
  '$browser_version', '$os', '$device_type', '$viewport_height', '$viewport_width',
  'change_count', 'context', 'error_type', 'filter_category', 'filter_count',
  'has_query', 'query_length', 'step', 'trigger', 'view_mode', 'visible_count',
])

const reasons = new Set(['profile_revision_conflict', 'profile_multiple_rows', 'save_profile_failed'])

export function errorClass(name: unknown) {
  return typeof name === 'string' && /^[A-Za-z]{1,48}Error$/.test(name) ? name : 'Error'
}

// Keep only JS frame names and source positions. Drop the original message,
// cause, directories, URLs and lines that do not match a stack frame.
export function serverException(error: unknown) {
  const name = errorClass(error instanceof Error ? error.name : undefined)
  const safe = new Error(name)
  safe.name = name
  const frames = error instanceof Error ? error.stack?.split('\n').slice(1) ?? [] : []
  const locations = frames.flatMap(line => {
    const match = line.match(/^\s+at (?:([\w.$ <>-]+) \()?[^:?@#]*\/([\w.-]+\.[cm]?[jt]sx?:\d+:\d+)\)?$/)
    if (!match) return []
    return ['    at ' + (match[1] || '?') + ' (/app/' + match[2] + ')']
  })
  safe.stack = [name, ...locations].join('\n')
  return safe
}

export function isTelemetryId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
}

// Exception messages and source context can contain the full request. Keep
// only the error class and positions in built scripts for diagnostics.
function exceptionDetails(exception: Properties) {
  const type = errorClass(exception?.type)
  const frames = exception?.stacktrace?.frames
  return {
    type, value: type,
    stacktrace: {
      type: 'raw',
      frames: Array.isArray(frames) ? frames.flatMap(frame => {
        const file = typeof frame?.filename === 'string'
          ? frame.filename.split(/[?#]/, 1)[0].match(/\/_next\/static\/chunks\/[\w./%[\]()~@-]+\.js$/)
          : null
        if (!file) return []
        return [{
          filename: window.origin + file[0],
          platform: 'web:javascript',
          function: typeof frame.function === 'string' && /^[\w.$ <>-]{1,160}$/.test(frame.function)
            ? frame.function : '?',
          in_app: frame.in_app === true,
          ...(isTelemetryId(frame.chunk_id) && { chunk_id: frame.chunk_id }),
          lineno: Number(frame.lineno) || 0,
          colno: Number(frame.colno) || 0,
        }]
      }) : [],
    },
  }
}

export const privateEvent: BeforeSendFn = event => {
  if (!event || event.event === '$snapshot' || event.event === '$autocapture') return null
  const path = analyticsPath(window.location.pathname)
  const properties: Properties = { $pathname: path, $current_url: window.origin + path }
  for (const [key, value] of Object.entries(event.properties)) {
    if (!fields.has(key)) continue
    if (typeof value === 'boolean' || typeof value === 'number' ||
        (typeof value === 'string' && /^[\w .:-]+$/.test(value))) {
      properties[key] = value
    }
  }
  const reason = event.properties.error_code ?? event.properties.error ?? event.properties.error_message
  if (reason != null) properties.error_code = reasons.has(reason) ? reason : 'other'
  const exceptions = event.properties.$exception_list
  if (event.event === '$exception' && Array.isArray(exceptions)) {
    properties.$exception_list = exceptions.map(exceptionDetails)
  }
  return { event: event.event, uuid: event.uuid, timestamp: event.timestamp, properties }
}
