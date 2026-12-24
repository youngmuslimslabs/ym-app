import { describe, it, expect } from 'vitest'
import { isDevLoginEnabled } from './dev-login'

const ok = {
  NODE_ENV: 'development',
  NEXT_PUBLIC_ENABLE_DEV_LOGIN: 'true',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
}

describe('isDevLoginEnabled — inert everywhere except local development', () => {
  it('is on only when every condition holds', () => {
    expect(isDevLoginEnabled(ok)).toBe(true)
    expect(isDevLoginEnabled({ ...ok, NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321' })).toBe(true)
  })

  it('is off in production and test builds', () => {
    expect(isDevLoginEnabled({ ...ok, NODE_ENV: 'production' })).toBe(false)
    expect(isDevLoginEnabled({ ...ok, NODE_ENV: 'test' })).toBe(false)
  })

  it('is off without the explicit opt-in flag', () => {
    expect(isDevLoginEnabled({ ...ok, NEXT_PUBLIC_ENABLE_DEV_LOGIN: undefined })).toBe(false)
    expect(isDevLoginEnabled({ ...ok, NEXT_PUBLIC_ENABLE_DEV_LOGIN: 'false' })).toBe(false)
  })

  it('is off whenever Supabase is not local, even in development with the flag', () => {
    expect(isDevLoginEnabled({ ...ok, NEXT_PUBLIC_SUPABASE_URL: 'https://abcd.supabase.co' })).toBe(false)
    expect(isDevLoginEnabled({ ...ok, NEXT_PUBLIC_SUPABASE_URL: 'https://127.0.0.1.evil.com' })).toBe(false)
    expect(isDevLoginEnabled({ ...ok, NEXT_PUBLIC_SUPABASE_URL: 'not a url' })).toBe(false)
    expect(isDevLoginEnabled({ ...ok, NEXT_PUBLIC_SUPABASE_URL: undefined })).toBe(false)
  })
})
