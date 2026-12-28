import { redirect } from 'next/navigation'

import { HomeHeader, StatsStrip } from '@/components/home'
import { PageSection } from '@/components/layout/page-header'
import { ListRow, RowList } from '@/components/ui/list-row'
import { getAuthUser } from '@/lib/supabase/current-user'
import { fetchHomeStats, fetchMySessions, fetchUpcomingAttendance, fetchUserContext } from '@/lib/supabase/queries'

/** Check-in stays open for 60 minutes after the end of a session. */
const GRACE_MS = 60 * 60_000
/** The most sessions that Home lists. The schedule has all of them. */
const MAX_SESSIONS = 5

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

  // One more query, and only for a member with a conference. Null: it failed.
  const mySessions = conference ? await fetchMySessions(conference.conferenceId) : null
  const nowMs = Date.now()
  const onNow = (mySessions ?? []).filter(
    (s) => Date.parse(s.startAt) <= nowMs && nowMs < Date.parse(s.endAt) + GRACE_MS,
  )
  const comingUp = (mySessions ?? []).filter((s) => Date.parse(s.startAt) > nowMs)
  const scheduleHref = conference ? `/conferences/${conference.conferenceId}` : ''
  const timeZone = conference?.timezone
  const startTime = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })
  const dayAndTime = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: 'numeric', minute: '2-digit' })
  const where = (s: { room: string | null; speaker: string | null }) => [s.room, s.speaker].filter(Boolean).join(', ')

  const neighborNetName = userContext?.neighborNetName ?? null
  const subregionName = userContext?.subregionName ?? null
  const roles = userContext?.roles ?? []
  const place = [neighborNetName, subregionName].filter(Boolean).join(', ')

  return (
    <div>
      <HomeHeader
        conference={conference}
        signedUpCount={mySessions ? mySessions.length : null}
        neighborNetName={neighborNetName}
        subregionName={subregionName}
        roles={roles}
      />

      <div className="px-5 py-8 md:px-8 md:py-10">
        <div className="mx-auto max-w-3xl space-y-10">
          {onNow.length > 0 && (
            <PageSection title="Now">
              <RowList>
                {onNow.map((s) => (
                  <ListRow
                    key={s.id}
                    title={s.title}
                    detail={[s.room, `started at ${startTime.format(new Date(s.startAt))}`].filter(Boolean).join(', ')}
                    href={scheduleHref}
                  />
                ))}
              </RowList>
            </PageSection>
          )}

          {comingUp.length > 0 && (
            <PageSection title="Your sessions">
              <RowList>
                {comingUp.slice(0, MAX_SESSIONS).map((s) => (
                  <ListRow
                    key={s.id}
                    title={s.title}
                    detail={where(s) || undefined}
                    href={scheduleHref}
                    trailing={<span className="tabular-nums">{dayAndTime.format(new Date(s.startAt))}</span>}
                  />
                ))}
                {comingUp.length > MAX_SESSIONS && (
                  <ListRow title={`See all ${comingUp.length} sessions`} href={scheduleHref} />
                )}
              </RowList>
            </PageSection>
          )}

          {/* With a conference in the header, the member's place moves here. */}
          {conference && (place || roles.length > 0) && (
            <PageSection title={place ? 'Your NeighborNet' : 'Your roles'}>
              <RowList>
                <ListRow
                  title={place || roles.join(', ')}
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
