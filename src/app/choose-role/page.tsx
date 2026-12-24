import { redirect } from 'next/navigation'
import { getCurrentUserRow } from '@/lib/supabase/current-user'
import { createClient } from '@/lib/supabase/server'
import { hasNoOpenRole } from '@/lib/role-prompt'
import { ChooseRoleForm } from './ChooseRoleForm'

export const dynamic = 'force-dynamic'

export default async function ChooseRolePage() {
  const userRow = await getCurrentUserRow()
  if (!userRow) redirect('/login/')
  // Already has a role waiting or approved: nothing to ask.
  if (!(await hasNoOpenRole(await createClient(), userRow.id))) redirect('/home/')
  return <ChooseRoleForm userId={userRow.id} firstName={userRow.first_name} />
}
