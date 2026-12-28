import { createClient } from '@/lib/supabase/server'
import { getCurrentUserRow } from '@/lib/supabase/current-user'

export interface UpcomingAttendance {
  conferenceId: string
  name: string
  startDate: string
  endDate: string
  isLive: boolean
  /** The place of the conference, if the organisers gave one. */
  location: string | null
  /** The time zone of the conference, for session times. */
  timezone: string
}

interface ConferenceDates {
  id: string
  name: string
  start_date: string
  end_date: string
}

/** A session of a conference that the member signed up for. */
export interface MySession {
  id: string
  title: string
  room: string | null
  speaker: string | null
  startAt: string
  endAt: string
}

/**
 * The conference that starts first. Two conferences can start on the same
 * day, so the end date, the name and the id decide after that. The result
 * does not depend on the order of the rows from the database.
 */
export function pickMostImminent<T extends ConferenceDates>(conferences: T[]): T | null {
  const sorted = [...conferences].sort(
    (x, y) =>
      x.start_date.localeCompare(y.start_date) ||
      x.end_date.localeCompare(y.end_date) ||
      x.name.localeCompare(y.name) ||
      x.id.localeCompare(y.id),
  )
  return sorted[0] ?? null
}

/**
 * Fetch the current user's most-imminent published conference within
 * the next 30 days, or null if there isn't one.
 *
 * Why this filters by attendee instead of relying on RLS: the SELECT
 * policy on `conferences` (00013_conferences_feature.sql) is `EXISTS(attendee
 * row) OR is_event_admin(...)`. An event admin would otherwise see
 * every published conference here and the home page would render an
 * "Attending" card for a conference they aren't actually on. Explicit
 * filter on `conference_attendees.user_id` is the *intent* boundary;
 * RLS underneath is the security boundary.
 *
 * One query: the member's attendee rows, each with its conference. The
 * conference filters apply to the joined table, and `!inner` drops the
 * attendee rows whose conference does not pass them.
 *
 * The 30-day horizon is a product call: a conference 3 months out
 * isn't actionable from the home slot yet, so it doesn't earn it.
 */
export async function fetchUpcomingAttendance(): Promise<UpcomingAttendance | null> {
  const [supabase, userRow] = await Promise.all([createClient(), getCurrentUserRow()])
  if (!userRow) return null

  const today = new Date()
  const todayIso = today.toISOString().slice(0, 10)
  const horizon = new Date(today)
  horizon.setUTCDate(horizon.getUTCDate() + 30)
  const horizonIso = horizon.toISOString().slice(0, 10)

  const { data: rows, error } = await supabase
    .from('conference_attendees')
    .select('conferences!inner ( id, name, start_date, end_date, location, timezone )')
    .eq('user_id', userRow.id)
    .eq('conferences.status', 'published')
    .gte('conferences.end_date', todayIso)
    .lte('conferences.start_date', horizonIso)

  if (error) {
    console.error('fetchUpcomingAttendance: query failed', error)
    return null
  }

  const data = pickMostImminent((rows ?? []).map((r) => r.conferences))
  if (!data) return null

  const isLive = data.start_date <= todayIso && todayIso <= data.end_date

  return {
    conferenceId: data.id,
    name: data.name,
    startDate: data.start_date,
    endDate: data.end_date,
    isLive,
    location: data.location,
    timezone: data.timezone,
  }
}

/**
 * The sessions of one conference that the member signed up for, in time
 * order. Null when the query fails, so the caller can leave the block out:
 * "the load failed" must not look like "you are not signed up".
 */
export async function fetchMySessions(conferenceId: string): Promise<MySession[] | null> {
  const [supabase, userRow] = await Promise.all([createClient(), getCurrentUserRow()])
  if (!userRow) return null

  const { data: rows, error } = await supabase
    .from('session_signups')
    .select('sessions!inner ( id, title, room, speaker, start_at, end_at, conference_id )')
    .eq('user_id', userRow.id)
    .eq('sessions.conference_id', conferenceId)

  if (error) {
    console.error('fetchMySessions: query failed', error)
    return null
  }

  return (rows ?? [])
    .map((r) => r.sessions)
    .map((s) => ({
      id: s.id,
      title: s.title,
      room: s.room,
      speaker: s.speaker,
      startAt: s.start_at,
      endAt: s.end_at,
    }))
    .sort((a, b) => a.startAt.localeCompare(b.startAt) || a.title.localeCompare(b.title))
}
