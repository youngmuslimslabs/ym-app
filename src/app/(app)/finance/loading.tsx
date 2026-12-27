import { Skeleton } from '@/components/ui/skeleton'

/** Loading UI for the finance page. It has the shape of the real page. */
export default function FinanceLoading() {
  return (
    <div className="px-5 py-6 md:px-8 md:py-10" aria-busy="true" aria-label="Loading">
      <div className="mx-auto max-w-3xl space-y-10">
        <div className="space-y-4">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-5 w-52" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-[500px] w-full" />
        </div>
      </div>
    </div>
  )
}
