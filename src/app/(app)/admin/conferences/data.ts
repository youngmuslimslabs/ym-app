import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserRow } from '@/lib/supabase/current-user'
import type { AdminConferenceRow } from './types'

// Resolves the current user's public.users.id and returns it along with their
// admin status. Used by every admin server component to gate access. Cached per
// request so a page and its sections don't re-run the admin check.
export const resolveAdminContext = cache(async (): Promise<
  | { isAdmin: true; userId: string }
  | { isAdmin: false; userId: string | null; reason: 'unauth' | 'not-admin' }
> => {
  const [supabase, userRow] = await Promise.all([createClient(), getCurrentUserRow()])
  if (!userRow) return { isAdmin: false, userId: null, reason: 'unauth' }

  // is_event_admin() function is the single source of truth — same one RLS
  // policies use, so what we check here matches what the DB will allow.
  const { data: adminFlag, error } = await supabase.rpc('is_event_admin', {
    p_user_id: userRow.id,
  })
  // A failed check is not an answer. Stop here, so the error screen shows and
  // an admin is never told "you do not have access" because of a bad connection.
  if (error) throw new Error(`Admin check failed: ${error.message}`)
  if (!adminFlag) {
    return { isAdmin: false, userId: userRow.id, reason: 'not-admin' }
  }
  return { isAdmin: true, userId: userRow.id }
})

// Convenience: redirect non-admins away. Pages call this before any other
// data fetch so we never leak data to a non-admin even if RLS hadn't caught it.
// A signed-in member who is not an admin gets the "no access" screen, so the
// app says why the page did not open. All other cases go to /home, as before.
export async function requireAdmin(): Promise<string> {
  const ctx = await resolveAdminContext()
  if (!ctx.isAdmin) redirect(ctx.reason === 'not-admin' ? '/no-access/' : '/home/')
  return ctx.userId
}

export async function getAdminConferenceList(): Promise<AdminConferenceRow[]> {
  const supabase = await createClient()
  // RLS for conferences allows admins full SELECT, so this returns all rows.
  // We hand-count attendees because PostgREST's count modifier on a join
  // requires extra round-trips. One pass through conference_attendees gives
  // us a Map<conference_id, count> for free.
  const { data: confRows, error: confErr } = await supabase
    .from('conferences')
    .select('id, name, tagline, location, start_date, end_date, status')
    .order('start_date', { ascending: false })
  if (confErr || !confRows) return []

  const { data: attendeeRows } = await supabase
    .from('conference_attendees')
    .select('conference_id')
  const counts: Record<string, number> = {}
  for (const r of (attendeeRows ?? []) as { conference_id: string }[]) {
    counts[r.conference_id] = (counts[r.conference_id] ?? 0) + 1
  }

  return (confRows as AdminConferenceRow[]).map((c) => ({
    ...c,
    invitedCount: counts[c.id] ?? 0,
  }))
}
