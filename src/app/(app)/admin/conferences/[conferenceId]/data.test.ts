import { beforeEach, expect, it, vi } from 'vitest'
import { getConferenceScheduleData } from '@/app/(app)/conferences/[conferenceId]/data'
import { getAdminConferenceList } from '../data'
import { getConferenceEditorView } from './data'

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: () => db }))
vi.mock('@/lib/supabase/current-user', () => ({ getCurrentUserRow: async () => ({ id: 'guest' }) }))
vi.mock('@/app/(app)/people/data', () => ({
  getPeoplePageData: async () => ({ people: [], filterCategories: [] }),
}))

let failed: string
let missing: boolean
let empty: boolean

function read(table: string) {
  let key = table
  const query = {
    select: () => query,
    order: () => query,
    in: () => query,
    eq: (field: string) => {
      if (table === 'session_signups' && field === 'user_id') key = 'my_signups'
      return query
    },
    maybeSingle: () => ({
      data: missing ? null : { id: 'conference' },
      error: key === failed ? { message: 'Unavailable' } : null,
    }),
    range: () => {
      if (key === failed) return { data: null, error: { message: 'Unavailable' }, count: null }
      const rows: Record<string, object[]> = {
        sessions: [{ id: 'session' }],
        admin_conference_sessions: [{ id: 'session', check_in_code: 'SAMPLE' }],
        session_signups: [{ session_id: 'session' }, { session_id: 'session' }],
        my_signups: [{ session_id: 'session' }],
      }
      const data = empty ? [] : rows[key] ?? []
      return { data, count: data.length, error: null }
    },
  }
  return query
}

beforeEach(() => {
  vi.clearAllMocks()
  failed = ''
  missing = false
  empty = false
  db.from.mockImplementation(read)
  db.rpc.mockImplementation(read)
})

it('loads the editor through the admin function', async () => {
  const result = await getConferenceEditorView('conference')
  expect(db.rpc).toHaveBeenCalledWith('admin_conference_sessions',
    { p_conference_id: 'conference' }, { count: 'exact' })
  expect(result?.sessions[0].check_in_code).toBe('SAMPLE')
})

it.each(['conferences', 'conference_attendees', 'admin_conference_sessions',
  'session_signups', 'session_check_ins', 'session_feedback'])('stops editor on failed %s', async table => {
  failed = table
  await expect(getConferenceEditorView('conference')).rejects.toThrow()
})

it.each(['conferences', 'conference_attendees'])('stops conference list on failed %s', async table => {
  failed = table
  await expect(getAdminConferenceList()).rejects.toThrow()
})

it.each(['conferences', 'sessions', 'session_signups', 'my_signups', 'session_check_ins', 'session_feedback'])(
  'stops attendee actions on failed %s', async table => {
    failed = table
    await expect(getConferenceScheduleData('conference')).rejects.toThrow()
  },
)

it('keeps genuine missing and empty results distinct', async () => {
  missing = true
  expect(await getConferenceScheduleData('missing')).toBeNull()
  expect(await getConferenceEditorView('missing')).toBeNull()
  missing = false
  empty = true
  expect((await getConferenceScheduleData('empty'))?.sessions).toEqual([])
  expect(await getAdminConferenceList()).toEqual([])
})

it('resolves personal bookings separately from totals', async () => {
  const result = await getConferenceScheduleData('conference')
  expect(result?.mySignupSessionIds).toEqual(new Set(['session']))
  expect(result?.signupCounts).toEqual({ session: 2 })
})
