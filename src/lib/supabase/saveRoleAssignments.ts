import { writableRoles } from '@/lib/profile-completion'
import type { YMRoleEntry } from '@/contexts/OnboardingContext'
import type { createClient } from './client'

function toDateString(month?: number, year?: number): string | null {
  if (!month || !year) return null
  return `${year}-${String(month).padStart(2, '0')}-01`
}

// Both profile and onboarding edit a snapshot. A grant made after the form
// opened was never in that snapshot, so it cannot be an intentional removal.
export async function saveRoleAssignments(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  roles: YMRoleEntry[] | undefined,
  originalRoles: YMRoleEntry[],
): Promise<{ success: boolean; error?: string }> {
  if (!roles) return { success: true }

  const originals = new Map(writableRoles(originalRoles).map(role => [role.id, role]))
  // Leave unchanged rows alone in case an approver edited them in the meantime.
  const changes = writableRoles(roles).filter(role =>
    JSON.stringify(role) !== JSON.stringify(originals.get(role.id))
  )

  if (changes.length) {
    // Preserve the assignment id, scope and verification metadata on edits.
    const { error } = await supabase.from('role_assignments').upsert(changes.map(role => ({
      id: role.id,
      user_id: userId,
      role_type_id: role.roleTypeId || null,
      role_type_custom: role.roleTypeCustom || null,
      amir_user_id: role.amirUserId || null,
      amir_custom_name: role.amirCustomName || null,
      start_date: toDateString(role.startMonth, role.startYear),
      end_date: role.isCurrent ? null : toDateString(role.endMonth, role.endYear),
      is_active: role.isCurrent,
      notes: role.description || null,
    })), { onConflict: 'id' })
    if (error) return { success: false, error: 'Failed to save roles' }
  }

  const kept = new Set(roles.map(role => role.id))
  const removed = [...originals.keys()].filter(id => !kept.has(id))
  if (removed.length) {
    const { error } = await supabase.from('role_assignments')
      .delete()
      .eq('user_id', userId)
      .in('id', removed)
    if (error) return { success: false, error: 'Failed to delete roles' }
  }

  return { success: true }
}
