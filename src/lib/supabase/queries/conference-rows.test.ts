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
  { data: [2], count: 3, error: null },
  { data: null, count: 2, error: null },
  { data: [2], count: 2, error: { message: 'Unavailable' } },
])('rejects an incomplete or changed result', async second => {
  const range = vi.fn().mockResolvedValueOnce({ data: [1], count: 2, error: null }).mockResolvedValueOnce(second)
  await expect(conferenceRows({ range })).rejects.toThrow()
})
