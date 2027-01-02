import { describe, expect, it } from 'vitest'

import { DESKTOP_NAV, PRIMARY_NAV } from './nav-items'

describe('main navigation', () => {
  it('adds Fundraising just below Finance on desktop without changing phone icons', () => {
    expect(DESKTOP_NAV.map(item => item.label)).toEqual(['Home', 'People', 'Finance', 'Fundraising', 'Docs'])
    expect(PRIMARY_NAV.map(item => item.label)).toEqual(['Home', 'People', 'Finance', 'Docs'])
  })
})
