'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, MapPin } from 'lucide-react'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'
import { useIsMobile } from '@/hooks/use-mobile'
import { useBottomSheetDragToDismiss } from '@/hooks/use-bottom-sheet-drag'
import { useLastNonNull } from '@/hooks/use-last-non-null'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { CheckInDialog } from './CheckInDialog'
import { FeedbackForm } from './FeedbackForm'
import { canRemoveSignUp, canSignUp, getSessionState } from '../lib/checkInWindow'
import type { Session } from '../types'

interface Props {
  open: boolean
  // Stays set to the last-opened session while the sheet animates closed.
  session: Session | null
  timezone: string
  signedUp: boolean
  checkedIn: boolean
  feedback: { rating: number; comment: string | null } | null
  seatCount: number
  checkInError: string | null
  /** Why the last sign-up did not work. Shown above the button. */
  signupError?: string | null
  /** The result of the last action: the sheet shows it in place of the session. */
  outcome?: SessionOutcome | null
  pending: boolean
  now: Date
  onClose: () => void
  onSignup: (sessionId: string) => Promise<void>
  onCancel: (sessionId: string) => Promise<void>
  onCheckIn: (sessionId: string, code: string) => Promise<void>
  onSubmitFeedback: (
    sessionId: string,
    rating: number,
    comment: string
  ) => Promise<void>
}

export interface SessionOutcome {
  title: string
  text: string
}

export function SessionSheet({
  open,
  session,
  timezone,
  signedUp,
  checkedIn,
  feedback,
  seatCount,
  checkInError,
  signupError = null,
  outcome = null,
  pending,
  now,
  onClose,
  onSignup,
  onCancel,
  onCheckIn,
  onSubmitFeedback,
}: Props) {
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false)
  // The result keeps its place while the sheet closes, and takes the same
  // space as the session that was open.
  const lastOutcome = useLastNonNull(outcome)
  const done = open ? outcome : lastOutcome
  const contentRef = useRef<HTMLDivElement>(null)
  const heightRef = useRef(0)
  const rememberHeight = () => {
    heightRef.current = contentRef.current?.offsetHeight ?? 0
  }
  const doneButtonRef = useRef<HTMLButtonElement>(null)
  const hasOutcome = outcome != null
  useEffect(() => {
    if (hasOutcome) doneButtonRef.current?.focus({ preventScroll: true })
  }, [hasOutcome])
  // Once the check-in form is shown for an open session, keep it mounted even if
  // a background `now` tick pushes past the grace window mid-entry — otherwise
  // the slot would flip to 'missed', unmounting CheckInDialog and discarding a
  // code the attendee is actively typing. Reset each time a session is opened.
  const [checkInSticky, setCheckInSticky] = useState(false)
  const isMobile = useIsMobile()
  const { sheetRef, dragHandleProps } = useBottomSheetDragToDismiss({
    onDismiss: onClose,
  })

  // Compute state before the early return so the latch effects have a stable
  // slot kind to depend on (hooks must run unconditionally).
  const sessionId = session?.id ?? null
  const state = session
    ? getSessionState({
        startAt: session.start_at,
        endAt: session.end_at,
        isBreak: session.is_break,
        signedUp,
        checkedIn,
        hasFeedback: feedback != null,
        now,
      })
    : null
  const slotKind = state?.slot.kind ?? 'none'

  // `session` survives the close animation, so key the reset on (re)opening
  // rather than on the id going null. Both effects run on open, in order.
  useEffect(() => {
    if (open) setCheckInSticky(false)
  }, [sessionId, open])
  useEffect(() => {
    if (open && slotKind === 'check-in') setCheckInSticky(true)
  }, [sessionId, open, slotKind])

  if (!session || !state) return null

  const isBreak = session.is_break
  const { slot, window: w } = state
  const { inProgress, ended } = w
  const capacity = session.capacity
  const full = capacity != null && seatCount >= capacity && !signedUp
  const joinable = canSignUp(w, { isBreak, signedUp, full })
  const removable = canRemoveSignUp(w, { signedUp, checkedIn })

  // Body slot (see lib/checkInWindow). Check-in stays open through the 60-min
  // grace tail; the "missed check-in" notice only appears once it closes — and
  // never while the sticky latch is holding a mid-entry check-in open.
  const stickyCheckIn = checkInSticky && !checkedIn && slot.kind === 'missed'
  const showCheckInForm = slot.kind === 'check-in' || stickyCheckIn
  const showCheckedInWaiting = slot.kind === 'checked-in'
  const showFeedback = slot.kind === 'feedback'
  const showMissedNotice = slot.kind === 'missed' && !stickyCheckIn
  const inGracePeriod = (slot.kind === 'check-in' && slot.grace) || stickyCheckIn
  const hasBodySlot =
    showCheckInForm || showCheckedInWaiting || showFeedback || showMissedNotice

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
  }).format(new Date(session.start_at))
  const timeRangeLabel = `${formatTime(session.start_at, timezone)} – ${formatTime(
    session.end_at,
    timezone
  )}`

  // Bottom sheet on mobile (more thumb-friendly), right sheet on tablet+.
  const side = isMobile ? 'bottom' : 'right'

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        ref={isMobile ? sheetRef : undefined}
        side={side}
        className={cn(
          'flex flex-col p-0',
          isMobile ? 'h-auto max-h-[90vh]' : 'w-full sm:max-w-md',
          // The result state is Jade, with the wave and the close button to match.
          '[&>svg]:transition-[fill] [&>svg]:duration-300',
          done && 'bg-success text-success-foreground [&>button]:text-success-foreground [&>svg]:fill-success',
        )}
      >
        {done ? (
          <div
            className="session-done flex flex-1 flex-col justify-center px-5 pb-6 pt-10"
            style={{ minHeight: heightRef.current || undefined }}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
              className="size-6"
            >
              <path className="check-draw" d="M20 6 9 17l-5-5" />
            </svg>
            {/* The sheet needs a title for screen readers in each state. */}
            <SheetTitle className="mb-2.5 mt-2 font-display text-2xl font-normal uppercase leading-snug">
              {done.title}
            </SheetTitle>
            <p className="mb-6 leading-snug">{done.text}</p>
            <Button
              ref={doneButtonRef}
              size="lg"
              className="w-full justify-start bg-background text-success hover:bg-background/90 active:bg-background/80"
              onClick={onClose}
            >
              Back to the schedule
            </Button>
          </div>
        ) : (
          <div ref={contentRef} className="flex min-h-0 flex-1 flex-col">
          {isMobile && (
            // The drag area, with a visible handle.
            <div className="flex h-6 shrink-0 touch-none items-center justify-center" {...dragHandleProps} aria-hidden="true">
              <div className="h-1 w-10 rounded-full bg-border" />
            </div>
          )}
          <SheetHeader className="space-y-2 px-5 pb-5 pt-5 text-left">
            <p className="font-semibold text-muted-foreground">
              {dateLabel}, {timeRangeLabel}
            </p>
            <SheetTitle className="text-2xl font-bold leading-tight tracking-tight">{session.title}</SheetTitle>
            {session.speaker && <p className="text-muted-foreground">{session.speaker}</p>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {session.room && (
                <span className="inline-flex items-center gap-1.5">
                  <Icon icon={MapPin} size="sm" />
                  {session.room}
                </span>
              )}
              <span className={cn(inProgress && 'font-semibold text-success')}>
                {ended ? (w.inGrace ? 'Ended, check-in open' : 'Ended') : inProgress ? 'In progress' : 'Upcoming'}
              </span>
              {full && <span className="font-semibold text-destructive">Full</span>}
              {showFeedback && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-success">
                  <Icon icon={Check} size="sm" />
                  Checked in
                </span>
              )}
            </div>
          </SheetHeader>

          <div className="flex-1 space-y-6 overflow-y-auto px-5 pb-5">
            {session.description ? (
              <p className="leading-relaxed text-foreground/80">{session.description}</p>
            ) : (
              !hasBodySlot && <p className="text-muted-foreground">No description.</p>
            )}

            {showMissedNotice && (
              <p className="border-l-[3px] border-border pl-4 text-muted-foreground">
                You signed up, but you did not check in. Check-in closed 60 minutes after the session ended. You cannot
                rate this session.
              </p>
            )}

            {(showCheckInForm || showCheckedInWaiting) && (
              <CheckInDialog
                alreadyCheckedIn={showCheckedInWaiting}
                inGracePeriod={inGracePeriod}
                pending={pending}
                error={checkInError}
                onSubmit={(code) => {
                  rememberHeight()
                  return onCheckIn(session.id, code)
                }}
              />
            )}

            {showFeedback && (
              <FeedbackForm
                existing={feedback}
                pending={pending}
                onSubmit={(rating, comment) =>
                  onSubmitFeedback(session.id, rating, comment)
                }
              />
            )}
          </div>

          <div className="flex shrink-0 flex-col gap-3 px-5 pb-5 pt-2">
            {isBreak ? (
              <p className="text-muted-foreground">No sign-up needed. All attendees are welcome.</p>
            ) : removable ? (
              <>
                {slot.kind === 'none' && (
                  <p className="inline-flex items-center gap-1.5 font-semibold text-success">
                    <Icon icon={Check} size="sm" />
                    You&apos;re in
                  </p>
                )}
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full justify-start"
                  disabled={pending}
                  // Limited seats: the member cannot be sure to get the seat back,
                  // so the app asks first. Without a limit, Undo is enough.
                  onClick={() => (capacity != null ? setConfirmRemoveOpen(true) : onCancel(session.id))}
                >
                  {pending ? 'Leaving' : 'Leave this session'}
                </Button>
              </>
            ) : signedUp ? null : joinable ? (
              <>
                {signupError && (
                  <p role="alert" className="font-semibold text-destructive">
                    {signupError}
                  </p>
                )}
                <Button
                  size="lg"
                  className="w-full justify-start"
                  disabled={pending}
                  onClick={() => {
                    rememberHeight()
                    void onSignup(session.id)
                  }}
                >
                  {pending ? 'Signing you up' : signupError ? 'Try again' : 'Sign me up'}
                </Button>
              </>
            ) : !w.signUpOpen ? (
              <p className="text-muted-foreground">Sign-up is closed for this session.</p>
            ) : (
              <p className="text-muted-foreground">Full. All seats are taken.</p>
            )}
          </div>
          </div>
        )}
      </SheetContent>

      <Dialog
        open={confirmRemoveOpen}
        onOpenChange={(open) => !pending && setConfirmRemoveOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Leave this session?</DialogTitle>
            <DialogDescription>
              Seats are limited for{' '}
              <span className="font-semibold text-foreground">{session.title}</span>. If the session fills up, you
              cannot get your seat back.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={() => setConfirmRemoveOpen(false)}>
              Stay in the session
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={async () => {
                await onCancel(session.id)
                setConfirmRemoveOpen(false)
              }}
            >
              {pending ? 'Leaving' : 'Leave the session'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sheet>
  )
}

function formatTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}
