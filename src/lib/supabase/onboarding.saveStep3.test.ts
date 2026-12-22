import { describe, it, expect, vi, beforeEach } from 'vitest'

// Records what saveStep3 writes to role_assignments so we can prove it never
// deletes-and-reinserts a role (which would erase an approver's verification).
const { calls, existing } = vi.hoisted(() => ({
  calls: { upsert: [] as unknown[], insert: [] as unknown[], deletedIds: [] as string[][] },
  existing: { rows: [] as { id: string; role_types: { category: string } | null }[] },
}))

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ eq: () => Promise.resolve({ data: existing.rows, error: null }) }),
      upsert: (rows: unknown) => {
        calls.upsert.push(rows)
        return Promise.resolve({ error: null })
      },
      insert: (rows: unknown) => {
        calls.insert.push(rows)
        return Promise.resolve({ error: null })
      },
      delete: () => ({
        in: (_col: string, ids: string[]) => {
          calls.deletedIds.push(ids)
          return Promise.resolve({ error: null })
        },
      }),
    }),
  }),
}))

import { saveStep3 } from './onboarding'
import type { YMRoleEntry } from '@/contexts/OnboardingContext'

const role = (id: string, over: Partial<YMRoleEntry> = {}): YMRoleEntry => ({
  id,
  roleTypeId: 'type-nnc',
  isCurrent: true,
  startMonth: 3,
  startYear: 2025,
  ...over,
})

describe('saveStep3 — preserves approved roles', () => {
  beforeEach(() => {
    calls.upsert.length = 0
    calls.insert.length = 0
    calls.deletedIds.length = 0
    existing.rows = []
  })

  it('upserts by id and never deletes a role that is still in the form', async () => {
    existing.rows = [{ id: 'r1', role_types: { category: 'neighbor_net' } }]

    const result = await saveStep3('auth-1', { ymRoles: [role('r1')] }, 'user-1')

    expect(result).toEqual({ success: true })
    expect(calls.insert).toHaveLength(0) // no blind re-insert
    expect(calls.upsert).toHaveLength(1)
    expect((calls.upsert[0] as { id: string }[])[0].id).toBe('r1')
    expect(calls.deletedIds).toHaveLength(0) // r1 (maybe verified) is untouched
  })

  it('never writes verification columns from the client', async () => {
    await saveStep3('auth-1', { ymRoles: [role('r1')] }, 'user-1')

    const written = (calls.upsert[0] as Record<string, unknown>[])[0]
    expect(written).not.toHaveProperty('verification_status')
    expect(written).not.toHaveProperty('verified_by')
    expect(written).not.toHaveProperty('verified_at')
    expect(written).not.toHaveProperty('scope_id')
  })

  it('deletes only roles the member removed, and never system grants', async () => {
    existing.rows = [
      { id: 'keep', role_types: { category: 'neighbor_net' } },
      { id: 'removed', role_types: { category: 'neighbor_net' } },
      { id: 'event-admin', role_types: { category: 'system' } },
    ]

    await saveStep3('auth-1', { ymRoles: [role('keep')] }, 'user-1')

    expect(calls.deletedIds).toEqual([['removed']])
  })

  it('removing every role deletes only manageable ones', async () => {
    existing.rows = [
      { id: 'a', role_types: { category: 'neighbor_net' } },
      { id: 'event-admin', role_types: { category: 'system' } },
    ]

    await saveStep3('auth-1', { ymRoles: [] }, 'user-1')

    expect(calls.upsert).toHaveLength(0)
    expect(calls.deletedIds).toEqual([['a']])
  })
})
