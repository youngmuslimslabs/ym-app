import { getPeoplePageStream } from './data'
import { PAGE_SIZE } from './constants'
import { PeoplePageClient } from './PeoplePageClient'

export default async function PeoplePage() {
  const { firstPeople, allPeople, filterCategories } = await getPeoplePageStream(PAGE_SIZE)

  return (
    <PeoplePageClient
      initialPeople={firstPeople}
      allPeople={allPeople}
      filterCategories={filterCategories}
    />
  )
}
