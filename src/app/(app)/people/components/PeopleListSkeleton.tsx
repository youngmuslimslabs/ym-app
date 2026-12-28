import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface PeopleListSkeletonProps {
  count?: number
  /**
   * `auto`: rows on a phone and cards on desktop, as the card view shows.
   * `rows`: rows at each width, for the table view.
   */
  shape?: 'auto' | 'rows'
}

/**
 * The loading shape of the People list. It has the shape of the list that
 * comes after it, so rows do not change to cards when the members arrive.
 * CSS shows one of the two, as in the list: the width is not known on the server.
 */
export function PeopleListSkeleton({ count = 10, shape = 'auto' }: PeopleListSkeletonProps) {
  return (
    <div role="status" aria-label="Loading people">
      <div className={cn('divide-y border-y', shape === 'auto' && 'md:hidden')}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex min-h-14 items-center gap-3 px-1 py-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-56" />
            </div>
          </div>
        ))}
      </div>
      {shape === 'auto' && (
        <div className="hidden grid-cols-2 gap-4 md:grid lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="flex flex-col border p-6">
              <Skeleton className="size-12 rounded-full" />
              <div className="mt-4 space-y-2">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
