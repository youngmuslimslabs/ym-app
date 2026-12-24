import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Session cookie set by "I don't hold a role". Its value is the member's id, so it only
 * skips the prompt for that person: it lasts until the browser closes or they sign out,
 * and signing in as someone else is still asked.
 */
export const ROLE_PROMPT_SKIP_COOKIE = 'ym_role_prompt_skipped'

/**
 * True when the member has no role at all that is waiting for approval or approved.
 * Declined-only members count as having none, so they are asked again. Event Admin
 * and Role Admin rows count too, so admins are never prompted.
 */
export async function hasNoOpenRole(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from('role_assignments')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_active', true)
    .in('verification_status', ['pending', 'verified'])
  // If the lookup fails, let them through rather than trapping them on the prompt.
  if (error) return false
  return (count ?? 0) === 0
}
