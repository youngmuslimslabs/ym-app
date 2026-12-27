import { PageHeader, PageSection } from '@/components/layout/page-header'
import { StateMessage } from '@/components/ui/state-message'
import { AdminConferencesTable } from './components/AdminConferencesTable'
import { ConferenceCreateDialog } from './components/ConferenceCreateDialog'
import { isActiveConference } from './lib/lifecycle'
import { getAdminConferenceList, requireAdmin } from './data'

export const dynamic = 'force-dynamic'

export default async function AdminConferencesPage() {
  await requireAdmin()
  const conferences = await getAdminConferenceList()

  const active = conferences.filter((c) => isActiveConference(c))
  const past = conferences.filter((c) => !isActiveConference(c))

  return (
    <div className="px-5 py-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-4xl space-y-10">
        <PageHeader
          title="Conferences"
          description="Schedules, attendees and feedback."
          actions={<ConferenceCreateDialog />}
        />

        <PageSection title="Active">
          {active.length > 0 ? (
            <AdminConferencesTable rows={active} />
          ) : (
            <StateMessage title="No active conferences">
              Create a conference to set up a schedule, invite attendees and manage check-ins.
            </StateMessage>
          )}
        </PageSection>

        {past.length > 0 && (
          <PageSection title="Past">
            <AdminConferencesTable rows={past} showStatus={false} />
          </PageSection>
        )}
      </div>
    </div>
  )
}
