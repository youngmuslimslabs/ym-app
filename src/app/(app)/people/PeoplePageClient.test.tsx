import { Component, type ReactNode } from 'react'
import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PeoplePageClient } from './PeoplePageClient'
import type { PersonListItem } from './types'

let search = ''
vi.mock('next/navigation', () => ({
  usePathname: () => '/people/',
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('posthog-js/react', () => ({ usePostHog: () => null }))
vi.mock('posthog-js', () => ({ default: { capture: vi.fn() } }))
let mobile = true
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => mobile }))

const person = (n: number): PersonListItem => ({
  id: `id-${n}`,
  firstName: 'Member',
  lastName: `Number${n}`,
  email: `m${n}@youngmuslims.com`,
  region: null,
  subregion: null,
  neighborNet: null,
  roles: [],
  skills: [],
  isClaimed: true,
})
const people = (count: number) => Array.from({ length: count }, (_, i) => person(i + 1))

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <p>error page</p> : this.props.children
  }
}

beforeEach(() => {
  search = ''
  mobile = true
})

describe('PeoplePageClient', () => {
  it('shows the first members at once, then the full directory', async () => {
    const all = deferred<PersonListItem[]>()
    render(<PeoplePageClient initialPeople={people(20)} allPeople={all.promise} filterCategories={[]} />)

    // The row and the card of a member are both in the page. CSS shows one.
    expect(screen.getAllByText('Member Number1').length).toBeGreaterThan(0)
    expect(screen.getByRole('status')).toHaveTextContent('Loading all people')
    expect(screen.queryByRole('button', { name: /more/i })).not.toBeInTheDocument()

    await act(async () => {
      all.resolve(people(45))
    })

    expect(screen.getByRole('status')).toHaveTextContent('45 people')
    expect(screen.getAllByText('Member Number1').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /20 more/i })).toBeInTheDocument()
  })

  it('does not show a search result from the first members only', async () => {
    search = 'search=Number44'
    const all = deferred<PersonListItem[]>()
    render(<PeoplePageClient initialPeople={people(20)} allPeople={all.promise} filterCategories={[]} />)

    expect(screen.getByRole('status', { name: 'Loading people' })).toBeInTheDocument()
    expect(screen.queryByText('No people match')).not.toBeInTheDocument()

    await act(async () => {
      all.resolve(people(45))
    })

    expect(screen.getAllByText('Member Number44').length).toBeGreaterThan(0)
  })

  it('shows the loading shape for the table view until the full directory arrives', async () => {
    search = 'view=table'
    mobile = false
    const all = deferred<PersonListItem[]>()
    render(<PeoplePageClient initialPeople={people(20)} allPeople={all.promise} filterCategories={[]} />)

    expect(screen.getByRole('status', { name: 'Loading people' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    await act(async () => {
      all.resolve(people(45))
    })

    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByText('45 people')).toBeInTheDocument()
  })

  it('shows the error page when the full directory does not load', async () => {
    const all = deferred<PersonListItem[]>()
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <Boundary>
        <PeoplePageClient initialPeople={people(20)} allPeople={all.promise} filterCategories={[]} />
      </Boundary>,
    )

    await act(async () => {
      all.reject(new Error('load failed'))
    })

    expect(screen.getByText('error page')).toBeInTheDocument()
    quiet.mockRestore()
  })

  it('says "No people yet" only after an empty full directory arrives', async () => {
    const all = deferred<PersonListItem[]>()
    render(<PeoplePageClient initialPeople={[]} allPeople={all.promise} filterCategories={[]} />)
    expect(screen.queryByText('No people yet')).not.toBeInTheDocument()

    await act(async () => {
      all.resolve([])
    })

    expect(screen.getByText('No people yet')).toBeInTheDocument()
  })
})
