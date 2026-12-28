'use client'

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { ChevronLeft, Coffee, Plus } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { StateMessage } from '@/components/ui/state-message'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { decomposeTzIso } from '../../lib/datetime'
import { SessionPanel, type PanelMode } from './SessionPanel'
import type { AdminSession, ConferenceEditorView } from '../../types'

export interface ScheduleEditorHandle {
  openCreate: (date?: string) => void
  // Run `action` once the user has confirmed leaving any unsaved form. Used
  // by the parent ConferenceEditor to guard tab switches against data loss.
  attemptNav: (action: () => void) => void
}

interface Props {
  view: ConferenceEditorView
}

export const ScheduleEditor = forwardRef<ScheduleEditorHandle, Props>(
  function ScheduleEditor({ view }, ref) {
    const { conference, sessions, signupCounts, checkInCounts } = view

    const [mode, setMode] = useState<PanelMode>('empty')
    const [selectedSession, setSelectedSession] = useState<AdminSession | null>(
      null
    )
    const [createDefaultDate, setCreateDefaultDate] = useState<string | undefined>()
    const [pendingSavedId, setPendingSavedId] = useState<string | null>(null)
    const [pendingNav, setPendingNav] = useState<(() => void) | null>(null)

    // Track dirty state via a ref so attemptNav (called from the imperative
    // handle and from stale closures) always reads the latest value. The
    // callback must be stable identity: SessionPanel's cleanup effect lists
    // it in deps, and an inline arrow would re-fire on every parent render —
    // briefly clearing the dirty flag mid-form and bypassing the guard.
    const dirtyRef = useRef(false)
    const handlePanelDirtyChange = useCallback((dirty: boolean) => {
      dirtyRef.current = dirty
    }, [])

    // Monotonic nonce: bumped on every openCreate so the create-mode FormMode
    // remounts even when the same default date is reused. Without this, double-
    // clicking the header "Add session" with the same date would keep the prior
    // form's half-typed state.
    const [createNonce, setCreateNonce] = useState(0)

    // Don't overwrite an already-queued action — that would silently lose the
    // user's first navigation intent when a second click lands before they
    // dismiss the discard dialog.
    function attemptNav(action: () => void) {
      if (dirtyRef.current) setPendingNav((prev) => prev ?? action)
      else action()
    }

    // After a successful save (create or edit), router.refresh() repopulates
    // `view.sessions`. When the matching row arrives, flip the panel to view
    // mode against the fresh reference so the user sees the latest values.
    // TODO: if the saved row never appears (RLS scope change, server filtering,
    // refresh failure), pendingSavedId sits forever and the panel stays on the
    // form. Add a ~3s timeout fallback that clears the id and shows a "saved,
    // reload to see it" toast.
    useEffect(() => {
      if (!pendingSavedId) return
      const fresh = sessions.find((s) => s.id === pendingSavedId)
      if (fresh) {
        setSelectedSession(fresh)
        setMode('view')
        setPendingSavedId(null)
      }
    }, [sessions, pendingSavedId])

    // useCallback gives openCreate a stable identity so the imperative handle
    // doesn't rebuild every render. Safe with empty deps: dirtyRef is a ref,
    // and the setState calls are stable.
    const openCreate = useCallback((forDate?: string) => {
      const action = () => {
        setSelectedSession(null)
        setCreateDefaultDate(forDate)
        setCreateNonce((n) => n + 1)
        setMode('create')
      }
      if (dirtyRef.current) setPendingNav((prev) => prev ?? action)
      else action()
    }, [])

    // Same shape as the local attemptNav above; exposed for the parent so
    // tab switches at the ConferenceEditor level go through the same guard.
    const attemptNavImperative = useCallback((action: () => void) => {
      if (dirtyRef.current) setPendingNav((prev) => prev ?? action)
      else action()
    }, [])

    useImperativeHandle(
      ref,
      () => ({ openCreate, attemptNav: attemptNavImperative }),
      [openCreate, attemptNavImperative]
    )

    const groupedDays = useMemo(
      () => groupByDay(sessions, conference.timezone),
      [sessions, conference.timezone]
    )

    function selectSession(s: AdminSession) {
      setSelectedSession(s)
      setMode('view')
    }

    function changeMode(nextMode: PanelMode, session?: AdminSession | null) {
      setMode(nextMode)
      if (session !== undefined) setSelectedSession(session)
    }

    function afterDelete() {
      setSelectedSession(null)
      setMode('empty')
    }

    const panel = (
      <SessionPanel
        conference={conference}
        sessions={sessions}
        signupCounts={signupCounts}
        checkInCounts={checkInCounts}
        mode={mode}
        selectedSession={selectedSession}
        createDefaultDate={createDefaultDate}
        createNonce={createNonce}
        onModeChange={changeMode}
        onSaved={(id) => setPendingSavedId(id)}
        onAfterDelete={afterDelete}
        onDirtyChange={handlePanelDirtyChange}
        onCancelRequest={attemptNav}
      />
    )

    const discardDialog = (
      <Dialog
        open={pendingNav !== null}
        onOpenChange={(open) => !open && setPendingNav(null)}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Discard unsaved changes?</DialogTitle>
            <DialogDescription>
              Your edits will be lost. You cannot undo this.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingNav(null)}>
              Keep editing
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                const action = pendingNav
                setPendingNav(null)
                action?.()
              }}
            >
              Discard changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )

    // Empty conference: just the conference-level empty state (no panel) until
    // the user clicks "Add first" and enters create mode — then render the form
    // full-width since there's nothing to put in the left pane.
    if (sessions.length === 0) {
      return (
        <>
          {mode === 'create' ? (
            <div className="mx-auto flex min-h-[640px] max-w-2xl flex-col overflow-hidden border-x">
              {panel}
            </div>
          ) : (
            <div className="max-w-2xl px-5 py-6 md:px-8">
              <StateMessage
                title="No sessions yet"
                action={{
                  label: 'Add first session',
                  onClick: () => openCreate(conference.start_date),
                }}
              >
                Add sessions one at a time. Each session has a day, a time, a
                speaker, a room and a capacity.
              </StateMessage>
            </div>
          )}
          {discardDialog}
        </>
      )
    }

    // Phones show one pane at a time: the day list, or the panel once a session
    // (or the create form) is open, with a way back. From md they sit side by side.
    const panelOpen = mode !== 'empty'

    return (
      <div className="grid h-full grid-cols-1 overflow-hidden border-t md:grid-cols-2">
        <div
          className={cn(
            'overflow-y-auto md:border-r',
            panelOpen && 'hidden md:block'
          )}
        >
          {groupedDays.map(({ date, sessions: daySessions }) => (
            <section key={date} className="pb-6">
              <div className="sticky top-0 z-10 border-b bg-background px-5 pb-3 pt-5 md:px-8">
                <h2 className="text-[22px] font-bold leading-tight tracking-tight">
                  {format(parseISO(date), 'EEEE, MMMM d')}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {summarizeDay(daySessions)}
                </p>
              </div>
              <ul className="divide-y border-b">
                {daySessions.map((s) => (
                  <li key={s.id}>
                    <SessionRow
                      session={s}
                      timezone={conference.timezone}
                      selected={selectedSession?.id === s.id}
                      signupCount={signupCounts[s.id] ?? 0}
                      checkInCount={checkInCounts[s.id] ?? 0}
                      onSelect={() => attemptNav(() => selectSession(s))}
                    />
                  </li>
                ))}
              </ul>
              <div className="px-5 pt-3 md:px-8">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => openCreate(date)}
                  className="-ml-3 px-3 text-primary"
                >
                  <Icon icon={Plus} />
                  Add on {format(parseISO(date), 'EEEE')}
                </Button>
              </div>
            </section>
          ))}
        </div>
        <div
          className={cn(
            'flex flex-col overflow-hidden bg-background',
            !panelOpen && 'hidden md:flex'
          )}
        >
          {panelOpen && (
            <button
              type="button"
              onClick={() => attemptNav(() => changeMode('empty', null))}
              className="-mb-1 flex min-h-11 w-fit items-center gap-1 px-4 pt-2 font-semibold text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
            >
              <Icon icon={ChevronLeft} />
              All sessions
            </button>
          )}
          {panel}
        </div>
        {discardDialog}
      </div>
    )
  }
)

function SessionRow({
  session,
  timezone,
  selected,
  signupCount,
  checkInCount,
  onSelect,
}: {
  session: AdminSession
  timezone: string
  selected: boolean
  signupCount: number
  checkInCount: number
  onSelect: () => void
}) {
  const startWall = formatTime(decomposeTzIso(session.start_at, timezone).time)
  const endWall = formatTime(decomposeTzIso(session.end_at, timezone).time)
  const isFull =
    session.capacity != null && signupCount >= session.capacity

  // A row of the day list. It is a button, so it keeps aria-pressed. The
  // current row has a Royal line at its start edge.
  const rowClass = cn(
    'flex min-h-14 w-full items-center gap-3 border-l-[3px] py-3 pl-[17px] pr-5 text-left transition-colors duration-200 md:pl-[29px] md:pr-8',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
    selected
      ? 'border-primary bg-foreground/[0.04]'
      : 'border-transparent hover:bg-foreground/[0.04] active:bg-foreground/[0.07]'
  )

  if (session.is_break) {
    return (
      <button type="button" onClick={onSelect} aria-pressed={selected} className={rowClass}>
        <span className="w-[4.75rem] shrink-0 text-sm tabular-nums text-muted-foreground">
          <span className="block">{startWall}</span>
          <span className="block">{endWall}</span>
        </span>
        <span className="min-w-0 flex-1 text-muted-foreground">
          <span className="flex items-center gap-1.5 font-medium">
            <Icon icon={Coffee} size="sm" />
            <span className="truncate">{session.title}</span>
          </span>
          <span className="block truncate text-sm">
            {session.room ? `${session.room} · break` : 'Break'}
          </span>
        </span>
      </button>
    )
  }

  return (
    <button type="button" onClick={onSelect} aria-pressed={selected} className={rowClass}>
      <span className="w-[4.75rem] shrink-0 text-sm tabular-nums text-muted-foreground">
        <span className="block">{startWall}</span>
        <span className="block">{endWall}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{session.title}</span>
        {(session.speaker || session.room) && (
          <span className="block truncate text-sm text-muted-foreground">
            {[session.speaker, session.room].filter(Boolean).join(' · ')}
          </span>
        )}
      </span>
      {session.capacity != null && (
        <span className="hidden shrink-0 items-center gap-5 sm:flex">
          <RowStat
            value={`${signupCount}/${session.capacity}`}
            label={isFull ? 'Full' : 'Signed up'}
            tone={isFull ? 'destructive' : 'default'}
          />
          <RowStat
            value={String(checkInCount)}
            label="Checked in"
            tone={checkInCount === 0 ? 'muted' : 'default'}
          />
        </span>
      )}
    </button>
  )
}

// RowStat is local to ScheduleEditor — separate from SessionPanel's Stat
// because the row variant carries a tone for full/muted states.
function RowStat({
  value,
  label,
  tone,
}: {
  value: string
  label: string
  tone: 'default' | 'destructive' | 'muted'
}) {
  return (
    <span className="block text-right">
      <span
        className={cn(
          'block text-sm font-semibold tabular-nums leading-tight',
          tone === 'destructive' && 'text-destructive',
          tone === 'muted' && 'text-muted-foreground'
        )}
      >
        {value}
      </span>
      <span className="block text-xs text-muted-foreground">{label}</span>
    </span>
  )
}

// ---------------------------------------------------------------------------

interface DayGroup {
  date: string
  sessions: AdminSession[]
}

// Relies on `sessions` being sorted by start_at ascending (data.ts orders it).
// Day keys are sorted defensively; within-day order is preserved from input.
function groupByDay(sessions: AdminSession[], timezone: string): DayGroup[] {
  const map = new Map<string, AdminSession[]>()
  for (const s of sessions) {
    const day = decomposeTzIso(s.start_at, timezone).date
    if (!map.has(day)) map.set(day, [])
    map.get(day)!.push(s)
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, sessions]) => ({ date, sessions }))
}

function summarizeDay(daySessions: AdminSession[]): string {
  const sessions = daySessions.filter((s) => !s.is_break).length
  const breaks = daySessions.filter((s) => s.is_break).length
  const parts: string[] = []
  if (sessions > 0) parts.push(`${sessions} session${sessions === 1 ? '' : 's'}`)
  if (breaks > 0) parts.push(`${breaks} break${breaks === 1 ? '' : 's'}`)
  return parts.join(' · ')
}

function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const period = h >= 12 ? 'PM' : 'AM'
  const display = ((h + 11) % 12) + 1
  return `${display}:${m.toString().padStart(2, '0')} ${period}`
}
