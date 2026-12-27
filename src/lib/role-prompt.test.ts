import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { hasNoOpenRole } from './role-prompt'

// Minimal stand-in for the chained query: .from().select().eq().eq().in() resolves to the result.
function clientReturning(result: { count: number | null; error: unknown }) {
  const chain: Record<string, unknown> = {}
  chain.select = () => chain
  chain.eq = () => chain
  chain.in = () => Promise.resolve(result)
  return { from: () => chain } as unknown as SupabaseClient
}

describe('hasNoOpenRole', () => {
  it('asks when the member has no pending or verified role', async () => {
    expect(await hasNoOpenRole(clientReturning({ count: 0, error: null }), 'u1')).toBe(true)
  })
  it('does not ask when one is waiting for approval or approved', async () => {
    expect(await hasNoOpenRole(clientReturning({ count: 1, error: null }), 'u1')).toBe(false)
  })
  it('lets them through when the lookup fails', async () => {
    expect(await hasNoOpenRole(clientReturning({ count: null, error: { message: 'down' } }), 'u1')).toBe(false)
  })
})
