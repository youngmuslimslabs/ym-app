'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, MapPin } from 'lucide-react'
import { DarkHeader } from '@/components/layout/dark-header'
import { Icon } from '@/components/ui/icon'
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
import { SessionSheet, type SessionOutcome } from './components/SessionSheet'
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
  // Why the last sign-up did not work, and the result of the last action.
  // Both show in the sheet, for the session they belong to.
  const [signupError, setSignupError] = useState<{ sessionId: string; message: string } | null>(null)
  const [outcome, setOutcome] = useState<(SessionOutcome & { sessionId: string }) | null>(null)
  const [now, setNow] = useState<Date>(() => new Date())
  // Pending swap when the user tries to sign up for a session that overlaps
  // existing signups. The DB function does an atomic swap, but we surface the
  // replacement up-front so the user explicitly opts in instead of finding out
  // via a post-hoc toast.
  const [pendingSwap, setPendingSwap] = useState<{
    targetId: string
    conflicts: Session[]
    undo: boolean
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

  // The open session, for code that runs after a request.
  const openSessionRef = useRef<string | null>(null)
  useEffect(() => {
    openSessionRef.current = openSessionId
  }, [openSessionId])

  function closeSheet() {
    setOpenSessionId(null)
    setCheckInError(null)
    setSignupError(null)
    setOutcome(null)
  }

  function selectSession(id: string) {
    setCheckInError(null)
    // A sign-up error stays with its session: a late failure must not show on a different one.
    setSignupError((prev) => (prev && prev.sessionId === id ? prev : null))
    setOutcome(null)
    setOpenSessionId(id)
  }

  async function handleSignup(sessionId: string, { undo = false }: { undo?: boolean } = {}) {
    const target = view.sessions.find((s) => s.id === sessionId)
    if (!target) return
    // Mirror the swap rule in confirm_session_signup (00033): only signups the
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
      setPendingSwap({ targetId: sessionId, conflicts, undo })
      return
    }
    await performSignup(sessionId, { undo })
  }

  /** `undo`: the member took back a "leave". The result is a message, not the sheet. */
  // The newest handleSignup, for the Undo of a message that an older render made.
  const handleSignupRef = useRef(handleSignup)
  useEffect(() => {
    handleSignupRef.current = handleSignup
  })

  async function performSignup(sessionId: string, { undo, confirmedIds = [] }: { undo: boolean; confirmedIds?: string[] }) {
    setPending(true)
    setSignupError(null)
    try {
      const result = await signupForSession(sessionId, confirmedIds)
      if (!result.success && result.conflict_ids?.length) {
        const ids = new Set(result.conflict_ids)
        const conflicts = view.sessions.filter(s => ids.has(s.id))
        // Never confirm a session that this tab cannot name.
        if (conflicts.length === ids.size) {
          setPendingSwap({ targetId: sessionId, conflicts, undo })
          return
        }
      }
      if (!result.success) {
        if (undo) toast.error(result.error ?? 'Could not sign you up again')
        else {
          const message = result.error ?? 'Sign-up did not work. Check your connection, then try again.'
          setSignupError({ sessionId, message })
          // The member closed the sheet before the answer came: say it in a message.
          if (openSessionRef.current !== sessionId) toast.error(message)
        }
        return
      }

      const replacedIds = result.replaced_session_ids ?? []
      setView((prev) => {
        const newSignups = new Set(prev.mySignupSessionIds)
        const newCounts = { ...prev.signupCounts }
        for (const replacedId of replacedIds) {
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

      if (undo) {
        toast('You are in again')
        return
      }
      const target = view.sessions.find((s) => s.id === sessionId)
      const left = view.sessions.filter((s) => replacedIds.includes(s.id)).map((s) => s.title)
      const checkInOpen = target ? getCheckInWindow(target.start_at, target.end_at, new Date()).checkInOpen : false
      // The session is on: the check-in form is next, so the sheet stays on the session.
      if (checkInOpen && left.length === 0) {
        toast("You're in. Check in with the code.")
        return
      }
      setOutcome({
        sessionId,
        title: "You're in",
        text: [
          target?.room ? `${target.room}.` : null,
          left.length > 0
            ? `You left ${left.join(' and ')}.`
            : checkInOpen
              ? 'Check in with the code now.'
              : 'Check in with the code when the session starts.',
        ]
          .filter(Boolean)
          .join(' '),
      })
    } finally {
      setPending(false)
    }
  }

  async function handleCancel(sessionId: string) {
    setPending(true)
    try {
      const result = await cancelSignup(sessionId)
      if (!result.success) {
        toast.error(result.error ?? 'Could not leave the session')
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
      const left = view.sessions.find((s) => s.id === sessionId)
      closeSheet()
      // Undo is offered only when it is sure to work: a session with no seat limit.
      toast(left ? `You left ${left.title}` : 'You left the session', {
        action:
          left && left.capacity == null
            ? // Through the conflict check: Undo must not replace a different sign-up with no question.
              { label: 'Undo', onClick: () => void handleSignupRef.current(sessionId, { undo: true }) }
            : undefined,
      })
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
        return
      }
      setView((prev) => {
        const next = new Set(prev.myCheckInSessionIds)
        next.add(sessionId)
        return { ...prev, myCheckInSessionIds: next }
      })
      // While the session is on, the sheet shows the result. After the end,
      // the rating form is next, so a message is enough.
      const session = view.sessions.find((s) => s.id === sessionId)
      const ended = session ? getCheckInWindow(session.start_at, session.end_at, new Date()).ended : false
      if (ended) toast('Checked in')
      else setOutcome({ sessionId, title: 'Checked in', text: 'Rate the session when it ends.' })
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
        toast.error(result.error ?? 'Could not save your rating')
        return
      }
      setView((prev) => ({
        ...prev,
        myFeedback: { ...prev.myFeedback, [sessionId]: result.feedback! },
      }))
      toast(wasEdit ? 'Rating changed' : 'Rating sent')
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
      {/* The large dark header: this screen is the member's event. */}
      <DarkHeader>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight md:text-[32px]">{conference.name}</h1>
        {conference.tagline && <p className="mt-2 text-background/80">{conference.tagline}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-background/80">
          <span className="inline-flex items-center gap-2">
            <Icon icon={Calendar} size="sm" />
            {dateRangeLabel}
          </span>
          {conference.location && (
            <span className="inline-flex items-center gap-2">
              <Icon icon={MapPin} size="sm" />
              {conference.location}
            </span>
          )}
        </div>
      </DarkHeader>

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
        signupError={signupError && signupError.sessionId === sheetSession?.id ? signupError.message : null}
        outcome={outcome && outcome.sessionId === sheetSession?.id ? outcome : null}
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
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Replace your current sign-up?</DialogTitle>
            <DialogDescription>
              {pendingSwap && (
                <>
                  You are in{' '}
                  <span className="font-semibold text-foreground">
                    {pendingSwap.conflicts.map((c) => c.title).join(' and ')}
                  </span>{' '}
                  at the same time. If you sign up for{' '}
                  <span className="font-semibold text-foreground">
                    {view.sessions.find((s) => s.id === pendingSwap.targetId)?.title}
                  </span>
                  , you leave {pendingSwap.conflicts.length === 1 ? 'that session' : 'those sessions'}.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={() => setPendingSwap(null)}>
              Keep my sign-up
            </Button>
            <Button
              disabled={pending}
              onClick={async () => {
                if (!pendingSwap) return
                const targetId = pendingSwap.targetId
                setPendingSwap(null)
                await performSignup(targetId, {
                  undo: pendingSwap.undo,
                  confirmedIds: pendingSwap.conflicts.map(s => s.id),
                })
              }}
            >
              {pending ? 'Signing you up' : 'Replace my sign-up'}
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
