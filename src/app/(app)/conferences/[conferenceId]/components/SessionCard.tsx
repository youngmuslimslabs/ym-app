'use client'

import { useRef } from 'react'
import { Check, Clock, Coffee, MapPin, Star } from 'lucide-react'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'
import { useIsClamped } from '@/hooks/use-is-clamped'
import { canSignUp, getSessionState } from '../lib/checkInWindow'
import type { Session } from '../types'

interface Props {
  session: Session
  signedUp: boolean
  checkedIn: boolean
  feedback?: { rating: number; comment: string | null }
  seatCount: number
  now: Date
  onSelect: () => void
}

export function SessionCard({
  session,
  signedUp,
  checkedIn,
  feedback,
  seatCount,
  now,
  onSelect,
}: Props) {
  if (session.is_break) {
    return <BreakCard session={session} />
  }

  // Share the exact state machine the detail sheet uses, so a card badge and the
  // sheet body can never disagree about the same session.
  const { slot, window: w } = getSessionState({
    startAt: session.start_at,
    endAt: session.end_at,
    isBreak: false,
    signedUp,
    checkedIn,
    hasFeedback: feedback != null,
    now,
  })
  const { inProgress, ended } = w
  const upcoming = !inProgress && !ended
  // Chrome rule: a card stays visually ACTIVE while it still wants an action
  // from the attendee — an open check-in (in-session or grace tail) or an
  // unanswered feedback prompt. It only dims once it has nothing left to ask
  // (feedback submitted, check-in missed, or a session they never joined).
  const pendingCheckIn = slot.kind === 'check-in'
  const wantsAction = pendingCheckIn || (slot.kind === 'feedback' && !feedback)

  const capacity = session.capacity
  const full = capacity != null && seatCount >= capacity && !signedUp
  // RSVP stays open through the grace tail (same window as check-in), so a
  // never-signed-up card remains joinable — clickable and undimmed — until
  // sign-up closes at end + grace. Same rule the sheet footer uses.
  const joinable = canSignUp(w, { isBreak: false, signedUp, full })

  // Row look. A row that is on now, or that still wants an action, gets a
  // Jade tint. A finished row (ended, nothing left to do or join) is dimmed.
  const rowClass = cn(
    'relative flex w-full items-start gap-4 px-1 py-4 text-left transition-colors duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
    (inProgress || wantsAction) && 'bg-success/[0.08]',
    joinable && 'cursor-pointer hover:bg-foreground/[0.04]',
    full && 'opacity-60 cursor-not-allowed',
    ended && !wantsAction && !joinable && 'opacity-70'
  )

  return (
    <button
      type="button"
      onClick={full ? undefined : onSelect}
      disabled={full}
      className={rowClass}
      aria-label={`${session.title} — ${signedUp ? 'signed up' : full ? 'full' : joinable ? 'available' : 'ended'}`}
    >
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold [overflow-wrap:anywhere]">{session.title}</h3>
        {session.speaker && <p className="text-sm text-muted-foreground">{session.speaker}</p>}

        {session.description && upcoming && <ClampedDescription description={session.description} />}

        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {session.room && (
            <span className="inline-flex items-center gap-1.5">
              <Icon icon={MapPin} size="sm" />
              {session.room}
            </span>
          )}
          {checkedIn && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-success">
              <Icon icon={Check} size="sm" />
              Checked in
            </span>
          )}
          {slot.kind === 'check-in' && slot.grace && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-success">
              <Icon icon={Clock} size="sm" />
              Check in now
            </span>
          )}
          {slot.kind === 'missed' && <span>You didn&apos;t check in</span>}
          {slot.kind === 'feedback' && !feedback && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-primary underline underline-offset-4">
              <Icon icon={Star} size="sm" />
              Leave feedback
            </span>
          )}
          {feedback && (
            <span className="inline-flex items-center gap-1">
              You rated
              <span className="font-semibold tabular-nums text-foreground">{feedback.rating}/5</span>
            </span>
          )}
        </div>
      </div>

      {/* Status at the end of the row. One line each, so they never overlap. */}
      <div className="flex shrink-0 flex-col items-end gap-1 text-sm">
        {signedUp && (!ended || pendingCheckIn) && (
          <span className="inline-flex items-center gap-1 font-semibold text-success">
            <Icon icon={Check} size="sm" />
            Signed up
          </span>
        )}
        {full && <span className="font-semibold text-destructive">Full</span>}
        {inProgress && <span className="font-semibold text-success">Happening now</span>}
        {/* Explicit finished state (#68). Skipped while check-in is still open
            in the grace tail, where "Check in now" is the message that matters. */}
        {ended && !pendingCheckIn && <span className="text-muted-foreground">Ended</span>}
      </div>
    </button>
  )
}

// Extracted so the ref/state don't bloat SessionCard's render path for
// sessions without descriptions (breaks, ended sessions).
function ClampedDescription({ description }: { description: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const clamped = useIsClamped(ref, [description])

  return (
    <div className="relative mt-1">
      <p ref={ref} className="line-clamp-2 text-sm leading-relaxed text-foreground/80">
        {description}
      </p>
      {clamped && <span className="sr-only">Open the session to read more.</span>}
    </div>
  )
}

function BreakCard({ session }: { session: Session }) {
  return (
    <div className="flex items-center gap-3 px-1 py-3 text-muted-foreground">
      <Icon icon={Coffee} />
      <div>
        <h3 className="text-sm font-semibold">{session.title}</h3>
        {session.room && <p className="text-sm">{session.room}</p>}
      </div>
    </div>
  )
}
