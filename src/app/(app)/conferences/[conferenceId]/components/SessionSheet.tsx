'use client'

import { useEffect, useState } from 'react'
import { Check, MapPin } from 'lucide-react'
import { Icon } from '@/components/ui/icon'
import { cn } from '@/lib/utils'
import { useIsMobile } from '@/hooks/use-mobile'
import { useBottomSheetDragToDismiss } from '@/hooks/use-bottom-sheet-drag'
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

export function SessionSheet({
  open,
  session,
  timezone,
  signedUp,
  checkedIn,
  feedback,
  seatCount,
  checkInError,
  pending,
  now,
  onClose,
  onSignup,
  onCancel,
  onCheckIn,
  onSubmitFeedback,
}: Props) {
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false)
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
        className={cn('flex flex-col p-0', isMobile ? 'h-auto max-h-[90vh]' : 'w-full sm:max-w-md')}
      >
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

        <div className={cn('flex-1 space-y-6 overflow-y-auto px-5 pb-5', full && 'opacity-60')}>
          {session.description ? (
            <p className="leading-relaxed text-foreground/80">{session.description}</p>
          ) : (
            !hasBodySlot && <p className="text-muted-foreground">No description.</p>
          )}

          {showMissedNotice && (
            <div className="border-l-[3px] border-border pl-4">
              <h3 className="font-semibold">You didn&apos;t check in</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                A rating is open only to members who checked in.
              </p>
            </div>
          )}

          {(showCheckInForm || showCheckedInWaiting) && (
            <CheckInDialog
              alreadyCheckedIn={showCheckedInWaiting}
              inGracePeriod={inGracePeriod}
              pending={pending}
              error={checkInError}
              onSubmit={(code) => onCheckIn(session.id, code)}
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

        <div className="flex shrink-0 flex-col gap-2 px-5 pb-5 pt-2">
          {isBreak ? (
            <Button variant="outline" size="lg" className="w-full justify-start" onClick={onClose}>
              Close
            </Button>
          ) : removable ? (
            <Button
              variant="link-destructive"
              className="self-start px-0"
              disabled={pending}
              onClick={() => setConfirmRemoveOpen(true)}
            >
              Remove RSVP
            </Button>
          ) : signedUp ? null : joinable ? (
            <Button size="lg" className="w-full justify-start" disabled={pending} onClick={() => onSignup(session.id)}>
              {pending ? 'Signing you up' : 'Sign up'}
            </Button>
          ) : !w.signUpOpen ? (
            <Button variant="outline" size="lg" className="w-full justify-start" disabled>
              Session has ended
            </Button>
          ) : (
            <Button variant="outline" size="lg" className="w-full justify-start" disabled>
              Session full
            </Button>
          )}
        </div>
      </SheetContent>

      <Dialog
        open={confirmRemoveOpen}
        onOpenChange={(open) => !pending && setConfirmRemoveOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove your RSVP?</DialogTitle>
            <DialogDescription>
              You&apos;ll lose your spot for{' '}
              <span className="font-medium text-foreground">{session.title}</span>
              {capacity != null
                ? '. If the session fills up before you re-RSVP, you may not get a seat back.'
                : '.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setConfirmRemoveOpen(false)}
            >
              Keep RSVP
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={async () => {
                await onCancel(session.id)
                setConfirmRemoveOpen(false)
              }}
            >
              {pending ? 'Removing' : 'Remove RSVP'}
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
