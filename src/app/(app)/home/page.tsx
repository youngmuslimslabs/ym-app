import { redirect } from 'next/navigation'

import { HomeHeader, StatsStrip } from '@/components/home'
import { PageSection } from '@/components/layout/page-header'
import { ListRow, RowList } from '@/components/ui/list-row'
import { getAuthUser } from '@/lib/supabase/current-user'
import { fetchHomeStats, fetchUpcomingAttendance, fetchUserContext } from '@/lib/supabase/queries'

export default async function HomePage() {
  // These share one cached auth check + users-row read (current-user.ts).
  const [user, userContext, stats, conference] = await Promise.all([
    getAuthUser(),
    fetchUserContext(),
    fetchHomeStats(),
    fetchUpcomingAttendance(),
  ])

  if (!user) {
    redirect('/login/')
  }

  const neighborNetName = userContext?.neighborNetName ?? null
  const subregionName = userContext?.subregionName ?? null
  const roles = userContext?.roles ?? []
  const place = [neighborNetName, subregionName].filter(Boolean).join(', ')

  return (
    <div>
      <HomeHeader
        conference={conference}
        neighborNetName={neighborNetName}
        subregionName={subregionName}
        roles={roles}
      />

      <div className="px-5 py-8 md:px-8 md:py-10">
        <div className="mx-auto max-w-3xl space-y-10">
          {/* With a conference in the header, the member's place moves here. */}
          {conference && (place || roles.length > 0) && (
            <PageSection title={place ? 'Your NeighborNet' : 'Your roles'}>
              <RowList>
                <ListRow
                  title={place ?? roles.join(', ')}
                  detail={place && roles.length > 0 ? roles.join(', ') : undefined}
                />
              </RowList>
            </PageSection>
          )}

          <PageSection title="Start here">
            <RowList>
              <ListRow title="Find a member" detail="Search all of Young Muslims" href="/people" />
              <ListRow title="Read a guide or a procedure" detail="Halaqa topics, onboarding, events" href="/docs" />
              <ListRow title="Ask for a reimbursement" detail="The Finance request form" href="/finance" />
              <ListRow title="Update your profile" detail="Roles, projects, education, skills" href="/profile" />
            </RowList>
          </PageSection>

          {/* A failed count returns null. Hide the block, do not show zeros. */}
          {stats && (
            <PageSection title="Young Muslims today">
              <StatsStrip
                stats={[
                  { label: 'Active members', value: stats.activeMembers },
                  { label: 'NeighborNets', value: stats.neighborNets },
                  { label: 'New this week', value: stats.newThisWeek },
                ]}
              />
            </PageSection>
          )}
        </div>
      </div>
    </div>
  )
}
