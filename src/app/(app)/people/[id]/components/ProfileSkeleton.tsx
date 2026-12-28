import { Skeleton } from '@/components/ui/skeleton'

import { PersonFrame } from './PersonFrame'

/** The loading shape of a person's page: the member, then rows. */
export function ProfileSkeleton({ backUrl }: { backUrl?: string }) {
  return (
    <PersonFrame backUrl={backUrl}>
      <div role="status" aria-label="Loading the profile">
        <div className="mt-2 flex items-center gap-4">
          <Skeleton className="size-12 shrink-0 rounded-full" />
          <Skeleton className="h-8 w-52" />
        </div>
        <div className="mt-8 space-y-12">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-3">
              <Skeleton className="h-7 w-48" />
              <div className="divide-y border-y">
                <Skeleton className="my-3 h-8" />
                <Skeleton className="my-3 h-8" />
                <Skeleton className="my-3 h-8" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </PersonFrame>
  )
}
