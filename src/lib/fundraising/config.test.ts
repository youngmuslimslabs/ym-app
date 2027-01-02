import { describe, expect, it } from 'vitest'

import { isFundraisingDemo, isFundraisingDemoPath, fundraisingConfig } from './config'

describe('fundraising access settings', () => {
  it('requires authentication outside development demo', () => {
    expect(isFundraisingDemoPath('/fundraising/', {})).toBe(false)
    expect(fundraisingConfig({})).toEqual({ demo: false, enabled: false })
  })

  it('opens only the exact campaign paths, never the rest of YM', () => {
    const env = { NODE_ENV: 'development', YM_FUNDRAISING_DEMO: 'true' }
    for (const route of ['/fundraising/', '/api/fundraising/summary/', '/api/fundraising/recap/']) {
      expect(isFundraisingDemoPath(route, env)).toBe(true)
    }
    for (const route of ['/finance/', '/people/', '/api/users/', '/fundraising/admin/', '/api/fundraising/raw/', '/fundraising-fake/', '/fundraising/dares/', '/api/fundraising/dares/submit/']) {
      expect(isFundraisingDemoPath(route, env)).toBe(false)
    }
  })

  it('cannot activate production demo', () => {
    expect(isFundraisingDemo({ NODE_ENV: 'development', YM_FUNDRAISING_DEMO: 'true' })).toBe(true)
    expect(isFundraisingDemo({ NODE_ENV: 'production', YM_FUNDRAISING_DEMO: 'true' })).toBe(false)
    expect(isFundraisingDemoPath('/fundraising', { NODE_ENV: 'production', YM_FUNDRAISING_PUBLIC: 'true', YM_FUNDRAISING_DEMO: 'true' })).toBe(false)
  })
})
