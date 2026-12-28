import { Skeleton } from '@/components/ui/skeleton'

/**
 * The loading shape of the profile page: the back arrow, the member, then
 * five sections. It has the shape of the content that is coming.
 */
export function ProfilePageSkeleton() {
  return (
    <div className="flex min-h-screen flex-col bg-background" role="status" aria-label="Loading your profile">
      <header className="px-5 pt-safe md:px-8">
        <div className="mx-auto max-w-2xl">
          <div className="mt-2 size-11" />
          <div className="mt-2 flex items-center gap-4">
            <Skeleton className="size-12 shrink-0 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-8 w-44" />
              <Skeleton className="h-4 w-56" />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 px-5 py-8 md:px-8">
        <div className="mx-auto max-w-2xl space-y-12">
          <SectionSkeleton titleWidth="w-52">
            <div className="grid gap-5 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ))}
            </div>
          </SectionSkeleton>

          {/* Roles, projects, education: rows with a line between them. */}
          {['w-28', 'w-36', 'w-32'].map((titleWidth) => (
            <SectionSkeleton key={titleWidth} titleWidth={titleWidth}>
              <div className="divide-y border-y">
                {Array.from({ length: 2 }).map((_, i) => (
                  <div key={i} className="space-y-2 px-1 py-3">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                ))}
              </div>
            </SectionSkeleton>
          ))}

          <SectionSkeleton titleWidth="w-20">
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-28" />
              ))}
            </div>
          </SectionSkeleton>
        </div>
      </main>
    </div>
  )
}

function SectionSkeleton({ titleWidth, children }: { titleWidth: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Skeleton className={`h-7 ${titleWidth}`} />
        <Skeleton className="h-4 w-64" />
      </div>
      {children}
    </div>
  )
}
