import { PageHeader } from '@/components/layout/page-header'
import { Skeleton } from '@/components/ui/skeleton'

import { PeopleListSkeleton } from './components/PeopleListSkeleton'

/**
 * Loading UI for the People page.
 * Shown automatically by Next.js while the page's server component is loading.
 */
export default function PeopleLoading() {
  return (
    <div className="px-5 pb-10 pt-6 md:px-8 md:pt-8">
      <PageHeader title="People" />
      <div className="mt-4 flex items-center gap-2 py-3">
        <Skeleton className="h-12 flex-1 md:max-w-sm" />
        <Skeleton className="h-11 w-28" />
      </div>
      <PeopleListSkeleton />
    </div>
  )
}
