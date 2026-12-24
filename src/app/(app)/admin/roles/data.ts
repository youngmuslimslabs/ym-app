import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { RoleRequest } from '@/lib/supabase/queries/roleRequests'
import type { RoleType } from '@/lib/supabase/queries/roles'

// Super users hold a verified Role Admin role (permission roles.assign_any).
// has_my_permission() is the same check the database enforces inside every
// approval RPC, so what this page shows matches what the database will allow.
export const isRoleAdmin = cache(async (): Promise<boolean> => {
  const supabase = await createClient()
  const { data } = await supabase.rpc('has_my_permission', { p_permission: 'roles.assign_any' })
  return Boolean(data)
})

export async function requireRoleAdmin(): Promise<void> {
  if (!(await isRoleAdmin())) redirect('/home/')
}

export async function getRoleRequests(status: 'pending' | 'rejected' | 'verified' | 'all' = 'pending'): Promise<RoleRequest[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('list_role_requests', { p_status: status })
  if (error) {
    console.error('Error loading role requests:', error.message)
    return []
  }
  return data ?? []
}

export async function getRoleTypes(): Promise<RoleType[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('role_types')
    .select('id, name, code, category, scope_type, description, sort_order')
    .order('sort_order')
  return data ?? []
}
