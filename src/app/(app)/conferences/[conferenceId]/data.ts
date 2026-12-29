import { conferenceRows } from '@/lib/supabase/queries/conference-rows'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUserRow } from '@/lib/supabase/current-user'
import type {
  Conference,
  ScheduleView,
} from './types'

const SESSION_COLUMNS =
  'id, conference_id, start_at, end_at, title, description, speaker, room, is_break, capacity, created_at, updated_at'
// Migration 00030 grants only these schedule columns to authenticated readers.

/**
 * Fetch everything an attendee needs to render the schedule for one conference.
 * Returns null if:
 *   - User is not authenticated
 *   - Conference doesn't exist OR user has no read access to it (RLS)
 */
export async function getConferenceScheduleData(
  conferenceId: string
): Promise<ScheduleView | null> {
  const supabase = await createClient()

  // The user lookup, conference and sessions are independent — run them
  // together. RLS returns zero conference/session rows if the user isn't
  // invited, so nothing leaks by not waiting on the user row first.
  const [userRow, conferenceRes, sessions] = await Promise.all([
    getCurrentUserRow(),
    supabase.from('conferences').select('*').eq('id', conferenceId).maybeSingle(),
    conferenceRows(supabase.from('sessions')
      .select(SESSION_COLUMNS, { count: 'exact' }).eq('conference_id', conferenceId)
      .order('start_at').order('id')),
  ])
  if (conferenceRes.error) throw new Error('Could not load conference')
  if (!userRow || !conferenceRes.data) return null
  const currentUserId = userRow.id
  const conference = conferenceRes.data as Conference
  const sessionIds = sessions.map((s) => s.id)

  if (sessionIds.length === 0) {
    return {
      conference,
      sessions: [],
      signupCounts: {},
      mySignupSessionIds: new Set(),
      myCheckInSessionIds: new Set(),
      myFeedback: {},
      currentUserId,
    }
  }

  // Count seats without fetching other attendees' identities. Resolve the
  // current member's reservations separately, even on large schedules.
  const [signups, mine, checkIns, feedback] = await Promise.all([
    conferenceRows(supabase.from('session_signups')
      .select('session_id', { count: 'exact' }).in('session_id', sessionIds).order('id')),
    conferenceRows(supabase.from('session_signups')
      .select('session_id', { count: 'exact' }).in('session_id', sessionIds)
      .eq('user_id', currentUserId).order('id')),
    conferenceRows(supabase.from('session_check_ins')
      .select('session_id', { count: 'exact' }).in('session_id', sessionIds)
      .eq('user_id', currentUserId).order('id')),
    conferenceRows(supabase.from('session_feedback')
      .select('session_id, rating, comment', { count: 'exact' }).in('session_id', sessionIds)
      .eq('user_id', currentUserId).order('id')),
  ])
  const signupCounts: Record<string, number> = {}
  for (const row of signups) {
    signupCounts[row.session_id] = (signupCounts[row.session_id] ?? 0) + 1
  }
  const mySignupSessionIds = new Set(mine.map(row => row.session_id))
  const myCheckInSessionIds = new Set(checkIns.map(row => row.session_id))
  const myFeedback: ScheduleView['myFeedback'] = {}
  for (const f of feedback) {
    myFeedback[f.session_id] = { rating: f.rating, comment: f.comment }
  }

  return {
    conference,
    sessions,
    signupCounts,
    mySignupSessionIds,
    myCheckInSessionIds,
    myFeedback,
    currentUserId,
  }
}
