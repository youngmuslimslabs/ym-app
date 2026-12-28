import { fetchPeopleForDirectory, fetchPeopleFirstPage, fetchFilterCategories } from '@/lib/supabase/queries'
import type { PersonListItem, FilterCategory } from './types'

export async function getPeoplePageData(): Promise<{
  people: PersonListItem[]
  filterCategories: FilterCategory[]
}> {
  const [people, filters] = await Promise.all([
    fetchPeopleForDirectory(),
    fetchFilterCategories(),
  ])

  return { people, filterCategories: toFilterCategories(filters) }
}

function toFilterCategories(filters: Awaited<ReturnType<typeof fetchFilterCategories>>): FilterCategory[] {
  // Transform filter categories to match UI format
  return [
    { id: 'regions', label: 'Regions', options: filters.regions },
    { id: 'subregions', label: 'Subregions', options: filters.subregions },
    { id: 'neighborNets', label: 'NeighborNets', options: filters.neighborNets },
    { id: 'roles', label: 'Roles', options: filters.roles },
    { id: 'skills', label: 'Skills', options: filters.skills },
  ]
}

/**
 * The People page: the first members and the filters now, and the full
 * directory as a promise. The page shows the first members at once. The
 * promise goes to the client in the same response, when it is ready.
 */
export async function getPeoplePageStream(firstCount: number): Promise<{
  firstPeople: PersonListItem[]
  allPeople: Promise<PersonListItem[]>
  filterCategories: FilterCategory[]
}> {
  const firstPage = fetchPeopleFirstPage(firstCount)
  const filtersPromise = fetchFilterCategories()

  // The full load starts when the first members are read. When the two ran at
  // the same time, the first members were as slow as the full directory.
  const allPeople = firstPage.then(() => fetchPeopleForDirectory())
  // The client reads a failure of the full load. This stops a second report
  // of the same failure on the server.
  allPeople.catch(() => {})

  const [firstPeople, filters] = await Promise.all([firstPage, filtersPromise])

  return { firstPeople, allPeople, filterCategories: toFilterCategories(filters) }
}
