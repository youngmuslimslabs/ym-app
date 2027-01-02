import { createClient } from '@/lib/supabase/server'
import { isFundraisingDemo } from '@/lib/fundraising/config'
import type { FundraisingViewer } from '@/lib/fundraising/region'

interface ViewerAccess {
  allowed: boolean
  viewer: FundraisingViewer
}

/** Use the same active membership and NN → SR relationship as the Home page.
 * Keep auth/placement separate from the cached national fundraising results.
 */
export async function getFundraisingViewer(): Promise<ViewerAccess> {
  const guest: ViewerAccess = { allowed: false, viewer: { state: 'guest' } }
  if (isFundraisingDemo()) return { allowed: true, viewer: { state: 'guest' } }
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.getUser()
    const user = data.user
    if (error || !user?.email?.toLowerCase().endsWith('@youngmuslims.com')) return guest

    const unassigned: ViewerAccess = { allowed: true, viewer: { state: 'unassigned' } }
    const unavailable: ViewerAccess = { allowed: true, viewer: { state: 'unavailable' } }
    try {
      const member = await supabase.from('users').select('id').eq('auth_id', user.id).maybeSingle()
      if (member.error) return unavailable
      if (!member.data) return unassigned
      const membership = await supabase.from('memberships')
        .select('subregion_id, neighbor_nets(id, name, subregion_id, subregions(name)), subregions(name)')
        .eq('user_id', member.data.id).eq('status', 'active').maybeSingle()
      if (membership.error) return unavailable
      if (!membership.data) return unassigned

      const nn = membership.data.neighbor_nets
      const name = nn?.subregions?.name ?? membership.data.subregions?.name
      const srId = nn?.subregion_id ?? membership.data.subregion_id
      if (!name || !srId) return unassigned

      const roster = await supabase.from('neighbor_nets').select('id, name')
        .eq('subregion_id', srId).eq('is_active', true)
      if (roster.error) return { allowed: true, viewer: { state: 'unavailable' } }
      return { allowed: true, viewer: {
        state: 'region', name, srId, memberNN: nn?.name ?? null, memberNNId: nn?.id ?? null,
        roster: roster.data ?? [],
      } }
    } catch {
      // A failed placement lookup must not hide the national scoreboard.
      return unavailable
    }
  } catch {
    return guest
  }
}
