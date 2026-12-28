'use client'

import { useMemo, useState } from 'react'
import { ChevronRight, Star } from 'lucide-react'
import { Icon } from '@/components/ui/icon'
import { StateMessage } from '@/components/ui/state-message'
import { decomposeTzIso } from '../../lib/datetime'
import { SessionCommentsSheet } from './SessionCommentsSheet'
import type { AdminSession, SessionFeedbackAggregate } from '../../types'

interface Props {
  sessions: AdminSession[]
  feedbackBySession: Record<string, SessionFeedbackAggregate>
  timezone: string
  // Derived total — only used for the empty-state branch. Same value the tab
  // count badge consumes upstream, so we pass it through instead of re-summing.
  totalResponses: number
}

interface RankedRow {
  session: AdminSession
  count: number
  avgRating: number | null
}

// Ranked-by-rating list of ended sessions. Sessions with no feedback yet still
// appear (muted "Awaiting first response.") so admins can see what's pending
// rather than wondering where a session went. Empty state only when zero
// feedback rows exist conference-wide.
export function AdminFeedbackTab({
  sessions,
  feedbackBySession,
  timezone,
  totalResponses,
}: Props) {
  const [activeSession, setActiveSession] = useState<AdminSession | null>(null)
  const rows = useMemo(() => buildRows(sessions, feedbackBySession), [
    sessions,
    feedbackBySession,
  ])

  if (totalResponses === 0) {
    return (
      <StateMessage title="No feedback yet" className="max-w-2xl">
        After a session ends, attendees can rate it and leave a comment. Their
        responses rank here.
      </StateMessage>
    )
  }

  if (rows.length === 0) {
    // Edge case: there's feedback in the DB but no ended sessions in the
    // current view (e.g., all sessions still upcoming). Lands gracefully.
    return (
      <StateMessage title="Nothing has ended yet" className="max-w-2xl">
        Feedback opens after each session ends.
      </StateMessage>
    )
  }

  return (
    <div className="max-w-4xl space-y-3">
      <div className="text-sm text-muted-foreground">
        {totalResponses === 1
          ? '1 response across this conference'
          : `${totalResponses.toLocaleString()} responses across this conference`}
      </div>

      <ul className="divide-y border-y">
        {rows.map((row) => (
          <FeedbackRow
            key={row.session.id}
            row={row}
            timezone={timezone}
            onOpen={() => setActiveSession(row.session)}
          />
        ))}
      </ul>

      <SessionCommentsSheet
        session={activeSession}
        timezone={timezone}
        onClose={() => setActiveSession(null)}
      />
    </div>
  )
}

function FeedbackRow({
  row,
  timezone,
  onOpen,
}: {
  row: RankedRow
  timezone: string
  onOpen: () => void
}) {
  const startWall = decomposeTzIso(row.session.start_at, timezone)
  const dateLabel = formatDateLabel(startWall.date)
  // Awaiting-first-response rows are kept visible (admins want to know
  // what's pending) but they have nothing to drill into yet, so they don't
  // open the sheet.
  const interactive = row.avgRating !== null

  const text = (
    <span className="min-w-0 flex-1">
      <span className="block font-medium [overflow-wrap:anywhere]">{row.session.title}</span>
      <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">
        {dateLabel} · {formatTime(startWall.time)}
        {row.session.speaker ? ` · ${row.session.speaker}` : ''}
      </span>
    </span>
  )

  if (!interactive) {
    return (
      <li className="flex min-h-14 items-center gap-3 px-1 py-3">
        {text}
        <span className="shrink-0 text-sm text-muted-foreground">
          Awaiting first response
        </span>
      </li>
    )
  }

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open feedback for ${row.session.title}`}
        className="flex min-h-14 w-full items-center gap-3 px-1 py-3 text-left transition-colors duration-200 hover:bg-foreground/[0.04] active:bg-foreground/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {text}
        <span className="shrink-0 text-right">
          <span className="flex items-center justify-end gap-1 font-semibold tabular-nums">
            <Icon icon={Star} size="sm" className="fill-primary text-primary" />
            {row.avgRating!.toFixed(1)}
          </span>
          <span className="block text-sm tabular-nums text-muted-foreground">
            {row.count === 1 ? '1 response' : `${row.count} responses`}
          </span>
        </span>
        <Icon icon={ChevronRight} className="text-muted-foreground" />
      </button>
    </li>
  )
}

// ---------------------------------------------------------------------------

function buildRows(
  sessions: AdminSession[],
  feedbackBySession: Record<string, SessionFeedbackAggregate>
): RankedRow[] {
  const now = Date.now()
  const ended = sessions.filter(
    (s) => !s.is_break && new Date(s.end_at).getTime() < now
  )
  const rows: RankedRow[] = ended.map((session) => {
    const agg = feedbackBySession[session.id]
    if (!agg || agg.count === 0) {
      return { session, count: 0, avgRating: null }
    }
    return {
      session,
      count: agg.count,
      avgRating: agg.sum / agg.count,
    }
  })

  // Sort: rated sessions first by avg rating desc, then by response count
  // desc as a tiebreaker; awaiting-feedback sessions sink to the bottom in
  // chronological order (so admins can scan "what's pending next").
  rows.sort((a, b) => {
    if (a.avgRating === null && b.avgRating === null) {
      return a.session.start_at.localeCompare(b.session.start_at)
    }
    if (a.avgRating === null) return 1
    if (b.avgRating === null) return -1
    if (a.avgRating !== b.avgRating) return b.avgRating - a.avgRating
    return b.count - a.count
  })
  return rows
}

function formatDateLabel(date: string): string {
  // date = "YYYY-MM-DD" — render as "Sat, Apr 25". Avoids parseISO/timezone
  // round-trips since the wall-clock is already in the conference timezone.
  const [y, m, d] = date.split('-').map(Number)
  const dateObj = new Date(Date.UTC(y, m - 1, d))
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(dateObj)
}

function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const period = h >= 12 ? 'PM' : 'AM'
  const display = ((h + 11) % 12) + 1
  return `${display}:${m.toString().padStart(2, '0')} ${period}`
}
