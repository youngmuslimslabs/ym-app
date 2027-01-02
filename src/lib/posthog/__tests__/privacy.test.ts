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
      token: 'phc_test', distinct_id: '123', query_length: 7, has_query: true, error_code: 'other',
      $current_url: window.origin + '/people/[id]', $pathname: '/people/[id]',
    })
    expect(JSON.stringify(result)).not.toContain('private')
  })

  it('retains error locations without exception text, query strings or page URLs', () => {
    const metadata = {
      platform: 'web:javascript', function: 'render', in_app: true,
      chunk_id: '12345678-1234-4234-8234-123456789abc',
    }
    const frames = [
      { filename: 'https://example.org/people/private' },
      { ...metadata, filename: '/_next/static/chunks/app~@123.js?q=private', lineno: 7, colno: 4, context_line: 'private' },
    ]
    const exception = { type: 'TypeError', value: 'private', stacktrace: { frames } }
    const result = privateEvent({
      ...data, event: '$exception', properties: { ...data.properties, $exception_list: [exception] },
    })
    expect(JSON.stringify(result)).not.toContain('private')
    expect(result?.properties.$exception_list[0].stacktrace.frames).toEqual([
      { ...metadata, filename: window.origin + '/_next/static/chunks/app~@123.js', lineno: 7, colno: 4 },
    ])
  })

  it('keeps only fixed failure codes', () => {
    for (const error of ['profile_revision_conflict', 'profile_multiple_rows', 'private']) {
      const result = privateEvent({ event: 'profile_save_failed', uuid: 'sample', properties: { error } })
      expect(result?.properties.error_code).toBe(error === 'private' ? 'other' : error)
    }
  })

  it('drops automatic interaction and malformed recordings', () => {
    expect(privateEvent(null)).toBeNull()
    for (const event of ['$snapshot', '$autocapture']) {
      expect(privateEvent({ ...data, event })).toBeNull()
    }
  })
  it('keeps replay structure but hides member data on first paint and after edits', () => {
    const attributes = {
      class: 'rounded', 'aria-label': 'private', title: 'private', value: 'private',
      href: '/people/private?back=private', src: 'https://example.org/private',
    }
    const frames = [
      { type: 4, data: { href: 'https://example.org/people/private?q=private#private', width: 400 } },
      { type: 2, data: { node: { tagName: 'div', attributes, childNodes: [{ textContent: 'private' }] } } },
      { type: 3, data: { source: 0, attributes: [{ id: 2, attributes }], texts: [{ id: 3, value: 'private' }] } },
      { type: 3, data: { source: 5, text: 'private' } },
      { type: 3, data: { source: 2, x: 10, y: 20, id: 2 } },
      { type: 5, data: { tag: '$pageview', payload: { href: '/people?q=private', extra: 'private' } } },
      { type: 6, data: { payload: 'private' } },
      { type: 2, cv: '2024-10', data: 'private' },
    ]
    const result = privateEvent({
      ...data, event: '$snapshot',
      properties: { ...data.properties, $session_id: 'session', $window_id: 'window', $snapshot_data: frames },
    })
    expect(result?.properties).toMatchObject({
      $session_id: 'session', $window_id: 'window', token: 'phc_test', distinct_id: '123',
    })
    const output = result?.properties.$snapshot_data
    expect(output).toHaveLength(6)
    expect(output[5].data.payload).toEqual({ href: window.origin + '/people' })
    expect(output[0].data.href).toBe(window.origin + '/people/[id]')
    expect(output[1].data.node.attributes).toEqual({ class: 'rounded' })
    expect(output[4]).toEqual(frames[4])
    expect(JSON.stringify(result)).not.toContain('private')
  })
})
