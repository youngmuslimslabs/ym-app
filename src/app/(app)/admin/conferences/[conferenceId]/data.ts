import { conferenceRows } from '@/lib/supabase/queries/conference-rows'
import { createClient } from '@/lib/supabase/server'
import { getPeoplePageData } from '@/app/(app)/people/data'
import type {
  Conference,
  ConferenceEditorView,
  SessionFeedbackAggregate,
} from '../types'

export async function getConferenceEditorView(
  conferenceId: string
): Promise<ConferenceEditorView | null> {
  const supabase = await createClient()

  const { data: confRow, error } = await supabase
    .from('conferences')
    .select('*')
    .eq('id', conferenceId)
    .maybeSingle()
  if (error) throw new Error('Could not load conference')
  if (!confRow) return null
  const conference = confRow as Conference

  const [sessions, attendeeRows, peopleData] = await Promise.all([
    conferenceRows(supabase.rpc('admin_conference_sessions',
      { p_conference_id: conferenceId }, { count: 'exact' })),
    conferenceRows(supabase.from('conference_attendees')
      .select('user_id', { count: 'exact' }).eq('conference_id', conferenceId).order('id')),
    getPeoplePageData(),
  ])
  const sessionIds = sessions.map(s => s.id)
  const invitedCount = attendeeRows.length
  const invitedUserIds = attendeeRows.map((r) => r.user_id)

  const signupCounts: Record<string, number> = {}
  const checkInCounts: Record<string, number> = {}
  const feedbackBySession: Record<string, SessionFeedbackAggregate> = {}
  let feedbackCount = 0

  if (sessionIds.length > 0) {
    const [signups, checkIns, feedback] = await Promise.all([
      conferenceRows(supabase.from('session_signups')
        .select('session_id', { count: 'exact' }).in('session_id', sessionIds).order('id')),
      conferenceRows(supabase.from('session_check_ins')
        .select('session_id', { count: 'exact' }).in('session_id', sessionIds).order('id')),
      conferenceRows(supabase.from('session_feedback')
        .select('session_id, rating', { count: 'exact' }).in('session_id', sessionIds).order('id')),
    ])
    for (const r of signups) {
      signupCounts[r.session_id] = (signupCounts[r.session_id] ?? 0) + 1
    }
    for (const r of checkIns) {
      checkInCounts[r.session_id] = (checkInCounts[r.session_id] ?? 0) + 1
    }
    for (const r of feedback) {
      const agg = feedbackBySession[r.session_id] ?? { count: 0, sum: 0 }
      agg.count += 1
      agg.sum += r.rating
      feedbackBySession[r.session_id] = agg
    }
    feedbackCount = feedback.length
  }

  return {
    conference,
    sessions,
    signupCounts,
    checkInCounts,
    feedbackBySession,
    invitedCount,
    feedbackCount,
    attendees: {
      people: peopleData.people,
      filterCategories: peopleData.filterCategories,
      invitedUserIds,
    },
  }
}
