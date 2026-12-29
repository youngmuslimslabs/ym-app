import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { saveProfile, type SaveProfileResult } from '../services/profileService'
import { useProfileForm } from './useProfileForm'

vi.mock('../services/profileService', () => ({ saveProfile: vi.fn() }))

const revision = { authId: 'auth', owner: 'member', user: 'v1', projects: {}, roles: {} }

it('keeps other drafts during an entry save and uses the returned version on removal', async () => {
  const { result } = renderHook(() => useProfileForm({ revision, ymProjects: [] }))
  act(() => {
    result.current.updateField('phoneNumber', 'draft')
    result.current.addProject()
    result.current.updateProject(0, { projectTypeCustom: 'Example' })
  })
  const id = result.current.formData.ymProjects![0].id
  const saved = { ...revision, projects: { [id]: 'v2' } }
  vi.mocked(saveProfile).mockResolvedValueOnce({ success: true, revision: saved })
  await act(async () => { await result.current.saveForm('ymProjects') })
  expect(result.current.originalData.phoneNumber).toBeUndefined()
  expect(result.current.changeCount).toBe(1)
  vi.mocked(saveProfile).mockResolvedValueOnce({ success: false, error: 'Network error' })
  await act(async () => { await result.current.saveForm('ymProjects', id) })
  expect(result.current.formData.ymProjects).toHaveLength(1)
  vi.mocked(saveProfile).mockResolvedValueOnce({ success: true, revision })
  await act(async () => { await result.current.saveForm('ymProjects', id) })
  expect(saveProfile).toHaveBeenLastCalledWith(
    { revision: saved, ymProjects: [] }, expect.objectContaining({ revision: saved }), id,
  )
  expect(result.current.formData.ymProjects).toEqual([])
  expect(result.current.formData.phoneNumber).toBe('draft')
  expect(result.current.hasChanges).toBe(true)
})

it('keeps edits made during a request and blocks overlapping saves', async () => {
  const { result } = renderHook(() => useProfileForm({ revision }))
  act(() => result.current.updateField('phoneNumber', 'first'))
  let finish!: (result: SaveProfileResult) => void
  vi.mocked(saveProfile).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  let request!: ReturnType<typeof result.current.saveForm>
  act(() => { request = result.current.saveForm() })
  act(() => result.current.updateField('phoneNumber', 'second'))
  expect((await result.current.saveForm()).success).toBe(false)
  const next = { ...revision, user: 'v2' }
  await act(async () => {
    finish({ success: true, revision: next })
    await request
  })
  expect(result.current.originalData.phoneNumber).toBe('first')
  expect(result.current.formData).toEqual({ phoneNumber: 'second', revision: next })
  expect(result.current.hasChanges).toBe(true)
  vi.mocked(saveProfile).mockResolvedValueOnce({ success: true, revision: { ...next, user: 'v3' } })
  await act(async () => { await result.current.saveForm() })
  expect(result.current.hasChanges).toBe(false)
})
