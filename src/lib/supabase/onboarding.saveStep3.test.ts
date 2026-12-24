import { beforeEach, describe, expect, it, vi } from 'vitest'
import { saveProfile } from '@/app/profile/services/profileService'
import type { YMRoleEntry } from '@/contexts/OnboardingContext'
import { saveStep3 } from './onboarding'

const { upsert, deleteIds, currentIds } = vi.hoisted(() => ({
  upsert: vi.fn(),
  deleteIds: vi.fn(),
  currentIds: new Set<string>(),
}))

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } } }) },
    from: (table: string) => {
      if (table === 'users') return {
        select: () => ({ eq: () => ({ single: async () => ({ data: { id: 'user-1' } }) }) }),
        update: () => ({ eq: async () => ({ error: null }) }),
      }
      if (table === 'user_projects') return {
        select: () => ({ eq: async () => ({ data: [] }) }),
        delete: () => ({ eq: async () => ({ error: null }) }),
      }
      if (table !== 'role_assignments') throw new Error('Unexpected table')
      return {
        select: () => ({ eq: async () => ({ data: [...currentIds].map(id => ({ id })) }) }),
        upsert,
        delete: () => ({ eq: () => ({ in: deleteIds }) }),
      }
    },
  }),
}))

const role = (id: string, over: Partial<YMRoleEntry> = {}): YMRoleEntry => ({
  id,
  roleTypeId: 'type-nnc',
  isCurrent: true,
  startMonth: 3,
  startYear: 2025,
  ...over,
})

describe.each([
  { name: 'onboarding', save: (ymRoles: YMRoleEntry[], originalRoles: YMRoleEntry[]) =>
    saveStep3('auth-1', { ymRoles, originalRoles }, 'user-1') },
  { name: 'profile', save: (ymRoles: YMRoleEntry[], originalRoles: YMRoleEntry[]) =>
    saveProfile({ ymRoles }, originalRoles) },
])('$name role saves', ({ save }) => {
  beforeEach(() => {
    currentIds.clear()
    upsert.mockReset().mockResolvedValue({ error: null })
    deleteIds.mockReset().mockImplementation(async (_column: string, ids: string[]) => {
      for (const id of ids) currentIds.delete(id)
      return { error: null }
    })
  })

  it('upserts edits by id without sending verification or scope fields', async () => {
    const result = await save([role('r1', { description: 'Edited' })], [role('r1')])

    expect(result).toEqual({ success: true })
    expect(upsert).toHaveBeenCalledWith(
      [expect.objectContaining({ id: 'r1', user_id: 'user-1', notes: 'Edited' })],
      { onConflict: 'id' },
    )
    const [written] = upsert.mock.calls[0][0]
    expect(written).not.toHaveProperty('verification_status')
    expect(written).not.toHaveProperty('verified_by')
    expect(written).not.toHaveProperty('verified_at')
    expect(written).not.toHaveProperty('scope_id')
    expect(deleteIds).not.toHaveBeenCalled()
  })

  it('only removes roles from the original snapshot, preserving concurrent and system grants', async () => {
    const system = role('event-admin', { roleTypeCategory: 'system' })
    const original = [role('keep'), role('removed'), system]
    for (const r of original) currentIds.add(r.id)
    currentIds.add('new-admin-grant')

    expect(await save([role('keep')], original)).toEqual({ success: true })
    expect(upsert).not.toHaveBeenCalled()
    expect(deleteIds).toHaveBeenCalledWith('id', ['removed'])
    expect([...currentIds]).toEqual(['keep', 'event-admin', 'new-admin-grant'])
  })

  it('never removes a later grant when clearing all editable roles', async () => {
    currentIds.add('removed')
    currentIds.add('later')
    expect(await save([], [role('removed')])).toEqual({ success: true })
    expect([...currentIds]).toEqual(['later'])
  })

  it('returns a failed deletion and retries with the same assignment id', async () => {
    deleteIds.mockResolvedValueOnce({ error: { message: 'delete refused' } })
    const original = [role('old')]
    const current = [role('new')]
    expect(await save(current, original)).toEqual({ success: false, error: 'Failed to delete roles' })
    expect(await save(current, original)).toEqual({ success: true })
    expect(upsert.mock.calls[0]).toEqual(upsert.mock.calls[1])
    expect(deleteIds).toHaveBeenCalledTimes(2)
  })

  it('does not delete anything after a failed upsert', async () => {
    upsert.mockResolvedValueOnce({ error: { message: 'write refused' } })
    expect(await save([role('new')], [role('old')])).toEqual({ success: false, error: 'Failed to save roles' })
    expect(deleteIds).not.toHaveBeenCalled()
  })
})
