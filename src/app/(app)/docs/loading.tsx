import { Skeleton } from '@/components/ui/skeleton'

/** Loading UI for the docs page. It has the shape of the real page. */
export default function DocsLoading() {
  return (
    <div className="px-5 py-6 md:px-8 md:py-10" aria-busy="true" aria-label="Loading">
      <div className="mx-auto max-w-3xl space-y-8">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-12 w-full" />
        <div className="space-y-3">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-6 w-32" />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </div>
  )
}
