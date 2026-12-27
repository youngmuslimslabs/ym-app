import { Skeleton } from '@/components/ui/skeleton'

/** Loading UI for Home. It has the shape of the real page. */
export function HomePageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="bg-foreground px-5 pb-8 pt-6 md:px-8 md:pb-10 md:pt-8">
        <div className="mx-auto max-w-3xl space-y-3">
          <Skeleton className="h-5 w-36 bg-background/20" />
          <Skeleton className="h-9 w-64 max-w-full bg-background/20" />
          <Skeleton className="h-5 w-44 bg-background/20" />
        </div>
      </div>
      <div className="px-5 py-8 md:px-8">
        <div className="mx-auto max-w-3xl space-y-10">
          <div className="space-y-3">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        </div>
      </div>
    </div>
  )
}
