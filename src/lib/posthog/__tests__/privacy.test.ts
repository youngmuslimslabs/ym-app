import { afterEach, describe, expect, it } from 'vitest'
import { analyticsPath, privateEvent } from '../privacy'

describe('analytics paths', () => {
  it.each([
    ['/', '/'],
    ['/people/?q=private', '/people'],
    ['/people/private?back=%2Fpeople%3Fq%3Dprivate', '/people/[id]'],
    ['/admin/conferences/private/', '/admin/conferences/[conferenceId]'],
    ['/conferences/private#speaker', '/conferences/[conferenceId]'],
    ['/profile/#private', '/profile'],
    ['/people/private/extra', '/unknown'],
    ['/private', '/unknown'],
  ])('maps %s to a fixed route', (input, expected) => {
    expect(analyticsPath(input)).toBe(expected)
  })
})

describe('outgoing browser events', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  const data = {
    uuid: 'example',
    properties: {
      token: 'phc_test', distinct_id: '123', query_length: 7, has_query: true,
      $current_url: '/people?q=private', $pathname: '/people/private',
      $session_entry_url: '/people?q=private', $referrer: 'https://example.org/private',
      $prev_pageview_pathname: '/people/private', $set: { email: 'private@example.org' },
      $set_once: { $initial_current_url: '/people?q=private' },
      utm_term: 'private', error_message: 'failed /people/private', filter_category: ['private'],
    },
    $set: { email: 'private@example.org' },
    $set_once: { $initial_referrer: 'private' },
  }

  it.each(['$pageview', '$identify', 'people_search_performed'])('filters %s after SDK enrichment', event => {
    window.history.replaceState(null, '', '/people/private?back=%2Fpeople%3Fq%3Dprivate#private')
    const result = privateEvent({ ...data, event })
    expect(result?.properties).toEqual({
      token: 'phc_test', distinct_id: '123', query_length: 7, has_query: true,
      $current_url: window.origin + '/people/[id]', $pathname: '/people/[id]',
    })
    expect(JSON.stringify(result)).not.toContain('private')
  })

  it('retains error locations without exception text, query strings or page URLs', () => {
    const frames = [
      { filename: 'https://example.org/people/private' },
      { filename: '/_next/static/chunks/app-123.js?q=private', lineno: 7, colno: 4, context_line: 'private' },
    ]
    const exception = { type: 'TypeError', value: 'private', stacktrace: { frames } }
    const result = privateEvent({
      ...data, event: '$exception', properties: { ...data.properties, $exception_list: [exception] },
    })
    expect(JSON.stringify(result)).not.toContain('private')
    expect(result?.properties.$exception_list[0].stacktrace.frames).toEqual([
      { filename: '/_next/static/chunks/app-123.js', lineno: 7, colno: 4 },
    ])
  })

  it('drops automatic interaction and recording payloads', () => {
    expect(privateEvent(null)).toBeNull()
    for (const event of ['$snapshot', '$autocapture']) {
      expect(privateEvent({ ...data, event })).toBeNull()
    }
  })
})
