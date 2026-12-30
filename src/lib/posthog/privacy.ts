import type { BeforeSendFn, PostHogConfig, Properties } from 'posthog-js'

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
  if (!event || event.event === '$autocapture') return null
  if (event.event === '$snapshot') {
    const { $snapshot_data, $snapshot_bytes, $session_id, $window_id, $lib, $lib_version, token, distinct_id } = event.properties
    if (!Array.isArray($snapshot_data)) return null
    const frames = $snapshot_data.flatMap(privateFrame)
    if (!frames.length) return null
    return {
      event: event.event, uuid: event.uuid, timestamp: event.timestamp,
      properties: {
        $snapshot_data: frames, $snapshot_bytes, $session_id, $window_id,
        $lib, $lib_version, token, distinct_id,
      },
    }
  }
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

export const replayOptions: PostHogConfig['session_recording'] = {
  maskAllInputs: true,
  maskTextSelector: '*',
  blockSelector: 'img, video, canvas, iframe, object, embed, script',
  recordHeaders: false,
  recordBody: false,
  // Keep rrweb frames inspectable until before_send. HTTP compression still applies.
  compress_events: false,
  maskCapturedNetworkRequestFn: request => {
    // The recorder passes only a name for navigation. Drop actual network requests.
    if (Object.keys(request).length !== 1) return null
    const name = replayUrl(request.name)
    return name ? { ...request, name } : null
  },
}

function replayUrl(url: string) {
  try {
    return window.origin + analyticsPath(new URL(url, window.origin).pathname)
  } catch {
    return null
  }
}

// Text masking leaves names in aria-label, contact links and searches in back links.
// Apply the same attribute allowlist to initial snapshots and subsequent mutations.
const layoutAttributes = new Set([
  'class', 'type', 'role', 'dir', 'hidden', 'disabled', 'width', 'height',
  'viewBox', 'd', 'fill', 'stroke', 'rr_width', 'rr_height', '_cssText',
])

function privateDom(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(privateDom)
  if (!value || typeof value !== 'object') return value
  const node = value as Properties
  const result: Properties = {}
  for (const [key, item] of Object.entries(node)) {
    if (key === 'attributes' && !Array.isArray(item) && item) {
      result.attributes = Object.fromEntries(Object.entries(item).filter(([name]) => layoutAttributes.has(name)))
    } else if (typeof item !== 'string' || key === 'tagName' || (key === 'textContent' && node.isStyle)) {
      result[key] = privateDom(item)
    } else if (key === 'textContent' || key === 'text' || key === 'value') {
      result[key] = item.replace(/\S/g, '*')
    }
  }
  return result
}

// Permit rrweb metadata, full snapshots, DOM edits and input/pointer activity.
// Exclude plugins, console logs, arbitrary custom payloads, canvas and opaque frames.
function privateFrame(frame: Properties): Properties[] {
  if (!frame?.data || typeof frame.data !== 'object' || frame.cv) return []
  const { type, timestamp, data } = frame
  if (type === 5 && (data.tag === '$pageview' || data.tag === '$url_changed')) {
    const href = typeof data.payload?.href === 'string' && replayUrl(data.payload.href)
    return href ? [{ type, timestamp, data: { tag: data.tag, payload: { href } } }] : []
  }
  if (type === 4 && typeof data.href === 'string') {
    const href = replayUrl(data.href)
    return href ? [{ type, timestamp, data: { href, width: data.width, height: data.height } }] : []
  }
  if (type === 2 || (type === 3 && [0, 1, 2, 3, 4, 5, 6, 12, 14].includes(data.source))) {
    return [{ type, timestamp, data: privateDom(data) }]
  }
  return []
}
