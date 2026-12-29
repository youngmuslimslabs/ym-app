import { createClient } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
import { conferenceRows } from './conference-rows'

it('reads through a server page limit smaller than the requested range', async () => {
  const range = vi.fn(async (from: number) => ({
    data: [1, 2, 3].slice(from, from + 2), count: 3, error: null,
  }))
  expect(await conferenceRows({ range })).toEqual([1, 2, 3])
  expect(range).toHaveBeenLastCalledWith(2, 1001)
})

it.each([
  { data: [], count: 2, error: null },
  { data: null, count: 2, error: null },
  { data: [2], count: 2, error: { message: 'Unavailable' } },
])('rejects an incomplete or changed result', async second => {
  const range = vi.fn().mockResolvedValueOnce({ data: [1], count: 2, error: null }).mockResolvedValueOnce(second)
  await expect(conferenceRows({ range })).rejects.toThrow()
})

it('restarts the real client query when a signup arrives between capped pages', async () => {
  const offsets: number[] = []
  const client = createClient('https://example.invalid', 'fixture', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async url => {
        const start = Number(new URL(String(url)).searchParams.get('offset'))
        offsets.push(start)
        const count = offsets.length === 1 ? 12 : 13
        const rows = Array.from({ length: count }, (_, id) => ({ id })).slice(start, start + 3)
        return new Response(JSON.stringify(rows), {
          status: 206,
          headers: { 'content-range': [start, start + rows.length - 1].join('-') + '/' + count },
        })
      },
    },
  })
  const data = await conferenceRows(client.from('session_signups').select('id', { count: 'exact' }).order('id'))
  expect(offsets).toEqual([0, 3, 0, 3, 6, 9, 12])
  expect(data).toEqual(Array.from({ length: 13 }, (_, id) => ({ id })))
})

it('stops after three unstable reads', async () => {
  const range = vi.fn(async (offset: number) => ({ data: [offset], count: 2 + offset, error: null }))
  await expect(conferenceRows({ range })).rejects.toThrow('changed during loading')
  expect(range).toHaveBeenCalledTimes(6)
})
