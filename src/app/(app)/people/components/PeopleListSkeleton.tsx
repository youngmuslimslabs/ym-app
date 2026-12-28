import { Skeleton } from '@/components/ui/skeleton'

/** The loading shape of the People list: rows with a round image and two lines. */
export function PeopleListSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="divide-y border-y" role="status" aria-label="Loading people">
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
  )
}
