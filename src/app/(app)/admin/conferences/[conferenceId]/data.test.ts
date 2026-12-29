import { beforeEach, expect, it, vi } from 'vitest'
import { getConferenceEditorView } from './data'

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: () => db }))
vi.mock('@/app/(app)/people/data', () => ({
  getPeoplePageData: async () => ({ people: [], filterCategories: [] }),
}))

beforeEach(() => {
  vi.clearAllMocks()
  db.from.mockImplementation((table: string) => {
    if (table === 'sessions') throw new Error('Unexpected direct session read')
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: () => ({ data: { id: 'conference' }, error: null }),
      in: () => ({ data: [], error: null }),
      data: [],
      error: null,
    }
    return query
  })
})

it('loads the requested conference through the admin function', async () => {
  const session = { id: 'session', check_in_code: 'SAMPLE' }
  db.rpc.mockResolvedValue({ data: [session], error: null })
  const result = await getConferenceEditorView('conference')
  expect(db.rpc).toHaveBeenCalledWith('admin_conference_sessions', { p_conference_id: 'conference' })
  expect(result?.sessions).toEqual([session])
})

it('stops the editor when its admin read fails', async () => {
  db.rpc.mockResolvedValue({ data: null, error: { message: 'Unavailable' } })
  await expect(getConferenceEditorView('conference')).rejects.toThrow('Could not load admin sessions')
})
