'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, Calendar, MapPin } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useLastNonNull } from '@/hooks/use-last-non-null'
import { ConferenceOnboardingBanner } from './components/ConferenceOnboardingBanner'
import { getCheckInWindow } from './lib/checkInWindow'
import { DaySchedule } from './components/DaySchedule'
import { SessionSheet } from './components/SessionSheet'
import {
  cancelSignup,
  checkInToSession,
  signupForSession,
  upsertFeedback,
} from './client-actions'
import type { ScheduleView, Session } from './types'

interface Props {
  initialView: ScheduleView
}

export function ScheduleContent({ initialView }: Props) {
  const [view, setView] = useState<ScheduleView>(initialView)
  const [openSessionId, setOpenSessionId] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // Wrong-code state lives inline in the CheckInDialog (it owns the destructive
  // chrome around the pin input). Everything else surfaces via Sonner toasts.
  const [checkInError, setCheckInError] = useState<string | null>(null)
  // Epoch ms until which the server is refusing this member's check-in
  // attempts for a session, after too many wrong codes (#73).
  const [checkInLockedUntil, setCheckInLockedUntil] = useState<number | null>(null)
  const [now, setNow] = useState<Date>(() => new Date())
  // Pending swap when the user tries to sign up for a session that overlaps
  // existing signups. The DB function does an atomic swap, but we surface the
  // replacement up-front so the user explicitly opts in instead of finding out
  // via a post-hoc toast.
  const [pendingSwap, setPendingSwap] = useState<{
    targetId: string
    conflicts: Session[]
  } | null>(null)

  // Tick `now` every 60s so time-derived states (in_progress / ended) update.
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(interval)
  }, [])

  const openSession: Session | null = useMemo(
    () => view.sessions.find((s) => s.id === openSessionId) ?? null,
    [view.sessions, openSessionId]
  )
  // The sheet keeps rendering the last session while it animates closed —
  // otherwise it swaps to an empty right-side placeholder mid-close (#57).
  const sheetSessionId = useLastNonNull(openSessionId)
  const sheetSession: Session | null = useMemo(
    () => view.sessions.find((s) => s.id === sheetSessionId) ?? null,
    [view.sessions, sheetSessionId]
  )

  function closeSheet() {
    setOpenSessionId(null)
    setCheckInError(null)
    setCheckInLockedUntil(null)
  }

  function selectSession(id: string) {
    setCheckInError(null)
    setCheckInLockedUntil(null)
    setOpenSessionId(id)
  }

  async function handleSignup(sessionId: string) {
    const target = view.sessions.find((s) => s.id === sessionId)
    if (!target) return
    // Mirror the swap rule in signup_for_session (00022): only signups the
    // user could still cancel — sign-up window open, not checked in — get
    // swapped out; everything else is attendance/no-show history and
    // survives, so don't warn about it. Uses a fresh clock, not the 60s-tick
    // `now`, so the dialog can't promise a swap the server won't perform.
    const fresh = new Date()
    const conflicts = view.sessions.filter(
      (s) =>
        s.id !== sessionId &&
        view.mySignupSessionIds.has(s.id) &&
        !view.myCheckInSessionIds.has(s.id) &&
        rangesOverlap(s.start_at, s.end_at, target.start_at, target.end_at) &&
        getCheckInWindow(s.start_at, s.end_at, fresh).signUpOpen
    )
    if (conflicts.length > 0) {
      setPendingSwap({ targetId: sessionId, conflicts })
      return
    }
    await performSignup(sessionId)
  }

  async function performSignup(sessionId: string) {
    setPending(true)
    try {
      const result = await signupForSession(sessionId)
      if (!result.success) {
        toast.error(result.error ?? 'Could not sign up')
        return
      }

      setView((prev) => {
        const newSignups = new Set(prev.mySignupSessionIds)
        const newCounts = { ...prev.signupCounts }
        for (const replacedId of result.replaced_session_ids ?? []) {
          if (newSignups.delete(replacedId)) {
            newCounts[replacedId] = Math.max(0, (newCounts[replacedId] ?? 1) - 1)
          }
        }
        if (!newSignups.has(sessionId)) {
          newSignups.add(sessionId)
          newCounts[sessionId] = (newCounts[sessionId] ?? 0) + 1
        }
        return { ...prev, mySignupSessionIds: newSignups, signupCounts: newCounts }
      })

      toast.success("You're signed up")
    } finally {
      setPending(false)
    }
  }

  async function handleCancel(sessionId: string) {
    setPending(true)
    try {
      const result = await cancelSignup(sessionId)
      if (!result.success) {
        toast.error(result.error ?? 'Could not cancel')
        return
      }
      setView((prev) => {
        const newSignups = new Set(prev.mySignupSessionIds)
        const newCounts = { ...prev.signupCounts }
        if (newSignups.delete(sessionId)) {
          newCounts[sessionId] = Math.max(0, (newCounts[sessionId] ?? 1) - 1)
        }
        return { ...prev, mySignupSessionIds: newSignups, signupCounts: newCounts }
      })
      toast.success('RSVP removed')
    } finally {
      setPending(false)
    }
  }

  async function handleCheckIn(sessionId: string, code: string) {
    setPending(true)
    setCheckInError(null)
    try {
      const result = await checkInToSession(sessionId, code)
      if (!result.success) {
        // Inline error stays in the dialog — it's a validation correction, not a notification.
        setCheckInError(result.error ?? 'Invalid code')
        if (result.retryAfterSeconds) {
          setCheckInLockedUntil(Date.now() + result.retryAfterSeconds * 1000)
        }
        return
      }
      setView((prev) => {
        const next = new Set(prev.myCheckInSessionIds)
        next.add(sessionId)
        return { ...prev, myCheckInSessionIds: next }
      })
      toast.success(
        result.alreadyCheckedIn ? 'You were already checked in' : "You're checked in"
      )
    } finally {
      setPending(false)
    }
  }

  async function handleSubmitFeedback(
    sessionId: string,
    rating: number,
    comment: string
  ) {
    setPending(true)
    try {
      const wasEdit = sessionId in view.myFeedback
      const result = await upsertFeedback(sessionId, rating, comment)
      if (!result.success || !result.feedback) {
        toast.error(result.error ?? 'Could not save feedback')
        return
      }
      setView((prev) => ({
        ...prev,
        myFeedback: { ...prev.myFeedback, [sessionId]: result.feedback! },
      }))
      toast.success(wasEdit ? 'Feedback updated' : 'Thanks for the feedback')
    } finally {
      setPending(false)
    }
  }

  const { conference } = view
  const dateRangeLabel = formatDateRange(conference.start_date, conference.end_date)

  return (
    // overflow-x-clip, not overflow-hidden: a hidden-overflow ancestor becomes
    // the (non-scrolling) scroll container and silently disables the sticky
    // day headers below (#68).
    <div className="overflow-x-clip">
      <header className="px-6 md:px-8 pt-10 md:pt-12 pb-6 border-b">
        <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
          {conference.name}
        </div>
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">
          {conference.tagline ?? conference.name}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="w-4 h-4" />
            {dateRangeLabel}
          </span>
          {conference.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4" />
              {conference.location}
            </span>
          )}
        </div>
      </header>

      <ConferenceOnboardingBanner conferenceId={conference.id} />

      <DaySchedule
        sessions={view.sessions}
        signupCounts={view.signupCounts}
        mySignupSessionIds={view.mySignupSessionIds}
        myCheckInSessionIds={view.myCheckInSessionIds}
        myFeedback={view.myFeedback}
        timezone={conference.timezone}
        now={now}
        onSelectSession={selectSession}
      />

      <SessionSheet
        open={openSession !== null}
        session={sheetSession}
        timezone={conference.timezone}
        signedUp={sheetSession ? view.mySignupSessionIds.has(sheetSession.id) : false}
        checkedIn={sheetSession ? view.myCheckInSessionIds.has(sheetSession.id) : false}
        feedback={sheetSession ? view.myFeedback[sheetSession.id] ?? null : null}
        seatCount={sheetSession ? view.signupCounts[sheetSession.id] ?? 0 : 0}
        checkInError={checkInError}
        checkInLockedUntil={checkInLockedUntil}
        pending={pending}
        now={now}
        onClose={closeSheet}
        onSignup={handleSignup}
        onCancel={handleCancel}
        onCheckIn={handleCheckIn}
        onSubmitFeedback={handleSubmitFeedback}
      />

      <Dialog
        open={pendingSwap !== null}
        onOpenChange={(next) => {
          if (pending) return
          if (!next) setPendingSwap(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-primary/10 p-2 shrink-0">
                <ArrowLeftRight className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0 text-left">
                <DialogTitle className="text-base">
                  Replace your current signup?
                </DialogTitle>
                <DialogDescription className="mt-1">
                  {pendingSwap && (
                    <>
                      Signing up for{' '}
                      <span className="text-foreground font-medium">
                        {view.sessions.find((s) => s.id === pendingSwap.targetId)?.title}
                      </span>{' '}
                      will remove your signup for{' '}
                      <span className="text-foreground font-medium">
                        {pendingSwap.conflicts
                          .map((c) => `"${c.title}"`)
                          .join(' and ')}
                      </span>
                      .
                    </>
                  )}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => setPendingSwap(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={async () => {
                if (!pendingSwap) return
                const targetId = pendingSwap.targetId
                setPendingSwap(null)
                await performSignup(targetId)
              }}
            >
              {pending ? 'Signing up…' : 'Yes, replace'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return new Date(aStart) < new Date(bEnd) && new Date(bStart) < new Date(aEnd)
}

function formatDateRange(startISO: string, endISO: string): string {
  const start = parseISO(startISO)
  const end = parseISO(endISO)
  if (startISO === endISO) return format(start, 'MMMM d, yyyy')
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `${format(start, 'MMMM d')}–${format(end, 'd, yyyy')}`
  }
  return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`
}
