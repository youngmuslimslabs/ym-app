import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/supabase/current-user', () => ({ getCurrentUserRow: vi.fn() }))

import { pickMostImminent } from './conferences'

const conf = (id: string, name: string, start_date: string, end_date: string) => ({
  id, name, start_date, end_date,
})

describe('pickMostImminent', () => {
  it('gives null for no conferences', () => {
    expect(pickMostImminent([])).toBeNull()
  })

  it('gives the conference that starts first', () => {
    const later = conf('a', 'Later', '2027-02-10', '2027-02-12')
    const sooner = conf('b', 'Sooner', '2027-01-05', '2027-01-07')
    expect(pickMostImminent([later, sooner])).toBe(sooner)
  })

  it('gives the same conference for each row order when the start date is the same', () => {
    const long = conf('a', 'Alpha', '2027-01-05', '2027-01-09')
    const short = conf('b', 'Beta', '2027-01-05', '2027-01-06')
    expect(pickMostImminent([long, short])).toBe(short)
    expect(pickMostImminent([short, long])).toBe(short)
  })

  it('uses the name, then the id, when the dates are the same', () => {
    const b = conf('2', 'Retreat B', '2027-01-05', '2027-01-06')
    const a = conf('3', 'Retreat A', '2027-01-05', '2027-01-06')
    const a0 = conf('1', 'Retreat A', '2027-01-05', '2027-01-06')
    expect(pickMostImminent([b, a, a0])).toBe(a0)
    expect(pickMostImminent([a0, a, b])).toBe(a0)
  })

  it('does not change the list it gets', () => {
    const list = [conf('a', 'Later', '2027-02-10', '2027-02-12'), conf('b', 'Sooner', '2027-01-05', '2027-01-07')]
    pickMostImminent(list)
    expect(list[0].id).toBe('a')
  })
})
