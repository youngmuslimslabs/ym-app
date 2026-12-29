import { expect, it, vi } from 'vitest'
import { getConferenceScheduleData } from '@/app/(app)/conferences/[conferenceId]/data'

const lookup = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      getUser: async () => ({ data: { user: { id: 'authenticated' } } }),
    },
    from(table: string) {
      const query = {
        select: () => query, eq: () => query, order: () => query,
        range: () => ({ data: [], count: 0, error: null }),
        maybeSingle: () => table === 'users' ? lookup() : { data: { id: 'conference' }, error: null },
      }
      return query
    },
  }),
}))

it('routes a failed member lookup to retry and preserves a genuine missing row', async () => {
  lookup.mockResolvedValueOnce({ data: null, error: { message: 'Unavailable' } })
  await expect(getConferenceScheduleData('conference')).rejects.toThrow('Could not load the current member')
  lookup.mockResolvedValueOnce({ data: null, error: null })
  await expect(getConferenceScheduleData('conference')).resolves.toBeNull()
})
