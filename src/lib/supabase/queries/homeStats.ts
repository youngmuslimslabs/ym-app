import { createClient } from '@/lib/supabase/server'

export interface HomeStats {
  activeMembers: number
  newThisWeek: number
  neighborNets: number
}

/**
 * Fetch the three counts shown in /home's StatsStrip:
 * - activeMembers: users who have ever logged in (claimed_at IS NOT NULL)
 * - newThisWeek: users who claimed their account in the last 7 days
 * - neighborNets: total NeighborNet rows
 *
 * "Active" maps to `claimed_at` (set on first auth) rather than just
 * created_at because the users table is bulk-populated via Google sync;
 * a user record can exist long before the human ever logs in. We count
 * the moment someone actually shows up.
 *
 * Returns null when a count fails.
 */
export async function fetchHomeStats(): Promise<HomeStats | null> {
  const supabase = await createClient()

  const sevenDaysAgo = new Date()
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
  const sevenDaysAgoIso = sevenDaysAgo.toISOString()

  const [activeRes, newRes, nnRes] = await Promise.all([
    supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .not('claimed_at', 'is', null),
    supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .gte('claimed_at', sevenDaysAgoIso),
    supabase
      .from('neighbor_nets')
      .select('*', { count: 'exact', head: true }),
  ])

  if (activeRes.error) console.error('fetchHomeStats: active members count failed', activeRes.error)
  if (newRes.error) console.error('fetchHomeStats: new-this-week count failed', newRes.error)
  if (nnRes.error) console.error('fetchHomeStats: neighbor_nets count failed', nnRes.error)

  // A failed count is not zero. Return null so Home hides the block: a wrong
  // "0 active members" is worse than no number.
  if (
    activeRes.error || newRes.error || nnRes.error ||
    activeRes.count === null || newRes.count === null || nnRes.count === null
  ) {
    return null
  }

  return {
    activeMembers: activeRes.count,
    newThisWeek: newRes.count,
    neighborNets: nnRes.count,
  }
}
