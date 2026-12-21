import { describe, it, expect, vi, beforeEach } from 'vitest'

// Records every write so each test can assert exactly what reached the DB.
interface Write {
  table: string
  op: 'insert' | 'update' | 'delete'
  payload?: unknown
}
let writes: Write[] = []
let existingMembership: { id: string } | null = null

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } } }) },
    from: (table: string) => {
      let op: Write['op'] | 'select' = 'select'
      const read = () => {
        if (op !== 'select') return { data: null, error: null }
        if (table === 'users') return { data: { id: 'user-1' }, error: null }
        if (table === 'memberships') return { data: existingMembership, error: null }
        return { data: [], error: null } // role_assignments: none yet
      }
      const builder = {
        select: () => builder,
        eq: () => builder,
        in: () => builder,
        single: async () => read(),
        maybeSingle: async () => read(),
        insert: (payload: unknown) => {
          op = 'insert'
          writes.push({ table, op, payload })
          return builder
        },
        update: (payload: unknown) => {
          op = 'update'
          writes.push({ table, op, payload })
          return builder
        },
        delete: () => {
          op = 'delete'
          writes.push({ table, op })
          return builder
        },
        then: <T>(onFulfilled: (v: ReturnType<typeof read>) => T) =>
          Promise.resolve(read()).then(onFulfilled),
      }
      return builder
    },
  }),
}))

import { completePart1Onboarding } from '../onboarding'

const writesTo = (table: string) => writes.filter((w) => w.table === table)
const completed = () =>
  writesTo('users').some(
    (w) => w.op === 'update' && 'onboarding_completed_at' in (w.payload as object),
  )

beforeEach(() => {
  writes = []
  existingMembership = null
})

describe('completePart1Onboarding', () => {
  it('places the member in their NeighborNet and records the picked role', async () => {
    const res = await completePart1Onboarding({
      subregionId: 'sr-1',
      neighborNetId: 'nn-1',
      roleTypeId: 'rt-1',
    })
    expect(res).toEqual({ success: true })
    // NeighborNet wins: the schema allows only one geography column per row.
    expect(writesTo('memberships')[0].payload).toMatchObject({
      user_id: 'user-1',
      neighbor_net_id: 'nn-1',
      subregion_id: null,
      region_id: null,
      status: 'active',
    })
    expect(writesTo('role_assignments')[0].payload).toEqual([
      expect.objectContaining({ role_type_id: 'rt-1', role_type_custom: null, is_active: true }),
    ])
    expect(completed()).toBe(true)
  })

  it('falls back to the subregion when the NeighborNet was "Other / N/A"', async () => {
    await completePart1Onboarding({ subregionId: 'sr-1' })
    expect(writesTo('memberships')[0].payload).toMatchObject({
      neighbor_net_id: null,
      subregion_id: 'sr-1',
    })
  })

  it('clears the other geography columns when updating an existing membership', async () => {
    existingMembership = { id: 'm-1' }
    await completePart1Onboarding({ subregionId: 'sr-1' })
    expect(writesTo('memberships')).toEqual([
      {
        table: 'memberships',
        op: 'update',
        payload: { neighbor_net_id: null, subregion_id: 'sr-1', region_id: null },
      },
    ])
  })

  it('saves a typed-in role as a custom title, not a role type id', async () => {
    await completePart1Onboarding({ roleTypeCustom: 'Masjid Liaison' })
    expect(writesTo('role_assignments')[0].payload).toEqual([
      expect.objectContaining({ role_type_id: null, role_type_custom: 'Masjid Liaison' }),
    ])
  })

  it('with every answer "Other / N/A", writes no membership or role and still completes', async () => {
    const res = await completePart1Onboarding({})
    expect(res).toEqual({ success: true })
    expect(writesTo('memberships')).toEqual([])
    expect(writesTo('role_assignments')).toEqual([])
    expect(completed()).toBe(true)
  })
})
