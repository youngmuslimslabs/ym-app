import { PageHeader, PageSection } from '@/components/layout/page-header'
import { requireAdmin } from './conferences/data'
import { SyncGoogleUsersButton } from './components/SyncGoogleUsersButton'

export const dynamic = 'force-dynamic'

export default async function AdminToolsPage() {
  await requireAdmin()

  return (
    <div className="px-5 py-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-3xl space-y-8">
        <PageHeader title="Admin tools" description="Only admins see this page." />

        <PageSection
          title="Sync Google Workspace users"
          description="Pulls all @youngmuslims.com accounts from Google and adds the new ones. It is safe to run at any time. It does not overwrite existing data."
        >
          <SyncGoogleUsersButton />
        </PageSection>
      </div>
    </div>
  )
}
