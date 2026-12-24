import { AssignRoleDialog } from '@/components/roles/AssignRoleDialog'
import { RoleRequestsList } from '@/components/roles/RoleRequestsList'
import { getRoleRequests, getRoleTypes, requireRoleAdmin } from './data'

export const dynamic = 'force-dynamic'

export default async function AdminRolesPage() {
  await requireRoleAdmin()
  const [requests, roleTypes] = await Promise.all([getRoleRequests('pending'), getRoleTypes()])

  return (
    <>
      <div className="flex flex-col gap-4 border-b px-6 pb-6 pt-10 md:flex-row md:items-end md:justify-between md:px-8 md:pt-12">
        <div>
          <div className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Admin</div>
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Roles</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Approve role requests and assign roles. Everything here is recorded in the audit log.
          </p>
        </div>
        <AssignRoleDialog roleTypes={roleTypes} />
      </div>

      <div className="px-6 py-8 md:px-8">
        <h2 className="mb-4 text-sm font-semibold">
          Pending requests <span className="font-normal text-muted-foreground">({requests.length})</span>
        </h2>
        <RoleRequestsList requests={requests} roleTypes={roleTypes} />
      </div>
    </>
  )
}
