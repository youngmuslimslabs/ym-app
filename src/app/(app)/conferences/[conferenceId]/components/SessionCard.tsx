'use client'

import { Check } from 'lucide-react'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'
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

type Tone = 'action' | 'good' | 'quiet'

interface RowLabel {
  text: string
  tone: Tone
  check?: boolean
}

const TONE_CLASS: Record<Tone, string> = {
  action: 'text-primary',
  good: 'text-success',
  quiet: 'text-muted-foreground',
}

/**
 * One row of the schedule. The label at the end says the one thing the member
 * can do, or where the member stands: "Sign up", "You're in", "Check in",
 * "Checked in", "Rate it", "You rated 4/5", "Missed check-in", "Full", "Ended".
 * A tap opens the session, in each state.
 */
export function SessionCard({ session, signedUp, checkedIn, feedback, seatCount, now, onSelect }: Props) {
  if (session.is_break) {
    return <BreakCard session={session} />
  }

  // The same state machine as the session sheet, so a row and the sheet can
  // never disagree about the same session.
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
  const wantsAction = slot.kind === 'check-in' || (slot.kind === 'feedback' && !feedback)

  const capacity = session.capacity
  const full = capacity != null && seatCount >= capacity && !signedUp
  // Sign-up stays open through the grace tail, the same window as check-in.
  const joinable = canSignUp(w, { isBreak: false, signedUp, full })

  const label: RowLabel = feedback
    ? { text: `You rated ${feedback.rating}/5`, tone: 'quiet' }
    : slot.kind === 'feedback'
      ? { text: 'Rate it', tone: 'action' }
      : slot.kind === 'check-in'
        ? { text: 'Check in', tone: 'good' }
        : checkedIn
          ? { text: 'Checked in', tone: 'good', check: true }
          : slot.kind === 'missed'
            ? { text: 'Missed check-in', tone: 'quiet' }
            : signedUp
              ? { text: "You're in", tone: 'good', check: true }
              : joinable
                ? { text: 'Sign up', tone: 'action' }
                : full && w.signUpOpen
                  ? { text: 'Full', tone: 'quiet' }
                  : { text: 'Ended', tone: 'quiet' }

  const finished = ended && !wantsAction && !joinable
  const where = [session.room, session.speaker].filter(Boolean).join(', ')

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex min-h-16 w-full items-start gap-3 px-1 py-3.5 text-left transition-colors duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        inProgress || wantsAction ? 'bg-success/10 hover:bg-success/[0.14]' : 'hover:bg-foreground/[0.04]',
        (finished || label.text === 'Full') && 'text-muted-foreground',
      )}
      aria-label={`${session.title}, ${label.text}`}
    >
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold [overflow-wrap:anywhere]">{session.title}</h3>
        {where && <p className="text-sm text-muted-foreground">{where}</p>}
      </div>
      <span
        className={cn(
          'mt-0.5 inline-flex max-w-[46%] shrink-0 items-center gap-1 text-right text-sm font-semibold',
          TONE_CLASS[label.tone],
        )}
      >
        {label.check && <Icon icon={Check} size="sm" />}
        {label.text}
      </span>
    </button>
  )
}

function BreakCard({ session }: { session: Session }) {
  return (
    <div className="flex min-h-16 flex-col justify-center px-1 py-3.5">
      <h3 className="font-semibold">{session.title}</h3>
      <p className="text-sm text-muted-foreground">
        {session.room ? `${session.room}. No sign-up needed` : 'No sign-up needed'}
      </p>
    </div>
  )
}
