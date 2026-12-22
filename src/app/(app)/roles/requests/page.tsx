import { redirect } from 'next/navigation'
import { RoleRequestsList } from '@/components/roles/RoleRequestsList'
import { getCurrentUserRow } from '@/lib/supabase/current-user'
import { getRoleRequests, getRoleTypes } from '../../admin/roles/data'

export const dynamic = 'force-dynamic'

// Approver inbox: anyone signed in may open it, but the database only returns the
// requests this person is allowed to decide (their own area of the hierarchy).
export default async function RoleRequestsPage() {
  const userRow = await getCurrentUserRow()
  if (!userRow) redirect('/login/')
  const [requests, roleTypes] = await Promise.all([getRoleRequests('pending'), getRoleTypes()])

  return (
    <>
      <div className="border-b px-6 pb-6 pt-10 md:px-8 md:pt-12">
        <div className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Approvals</div>
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Role requests</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          People in your area asking for a role. Approve what you can confirm; decline the rest with a short reason.
        </p>
      </div>
      <div className="px-6 py-8 md:px-8">
        <RoleRequestsList requests={requests} roleTypes={roleTypes} />
      </div>
    </>
  )
}
