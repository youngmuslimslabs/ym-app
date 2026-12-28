'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { StateMessage } from '@/components/ui/state-message'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SessionCard } from './SessionCard'
import { GRACE_MS } from '../lib/checkInWindow'
import type { Session } from '../types'

interface Props {
  sessions: Session[]
  signupCounts: Record<string, number>
  mySignupSessionIds: Set<string>
  myCheckInSessionIds: Set<string>
  myFeedback: Record<string, { rating: number; comment: string | null }>
  timezone: string
  now: Date
  onSelectSession: (sessionId: string) => void
}

export interface DayGroup {
  dayKey: string // YYYY-MM-DD in conference timezone (used for ordering / sticky headers)
  dayLabel: string // "Saturday, April 25"
  tabLabel: string // "Sat 25"
  blocks: TimeBlock[]
}

interface TimeBlock {
  startLabel: string // "9:00 AM"
  endLabel: string // "10:15 AM"
  startMs: number
  endMs: number
  sessions: Session[]
}

export function DaySchedule(props: Props) {
  const days = useMemo<DayGroup[]>(
    () => groupSessions(props.sessions, props.timezone),
    [props.sessions, props.timezone]
  )
  const nowMs = props.now.getTime()

  // The schedule follows the clock (#68). Until the member picks a day, the
  // open day is the first one that is not over. A day is over only when
  // check-in has closed too (end + grace). After the conference: the first day.
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const defaultDay = (
    days.find((day) => day.blocks.some((b) => b.endMs + GRACE_MS > nowMs)) ?? days[0]
  )?.dayKey
  const activeKey = pickedDay && days.some((d) => d.dayKey === pickedDay) ? pickedDay : defaultDay
  const activeDay = days.find((d) => d.dayKey === activeKey)

  const [mineOnly, setMineOnly] = useState(false)
  const isMine = (id: string) =>
    props.mySignupSessionIds.has(id) || props.myCheckInSessionIds.has(id) || id in props.myFeedback

  // Once, on arrival: if the conference is under way, jump to the block that's
  // on now (or next up), not the top of the day.
  const scrolledToNow = useRef(false)
  useEffect(() => {
    if (scrolledToNow.current) return
    scrolledToNow.current = true
    const current = currentBlockKey(days, nowMs)
    if (current) document.getElementById(current)?.scrollIntoView({ block: 'start' })
  }, [days, nowMs])

  if (days.length === 0 || !activeDay || !activeKey) {
    return (
      <div className="px-5 md:px-8">
        <StateMessage title="No sessions yet">The schedule shows here when the organisers add it.</StateMessage>
      </div>
    )
  }

  const blocks = activeDay.blocks
    .map((block) => ({
      ...block,
      sessions: mineOnly ? block.sessions.filter((s) => !s.is_break && isMine(s.id)) : block.sessions,
    }))
    .filter((block) => block.sessions.length > 0)

  return (
    <Tabs value={activeKey} onValueChange={setPickedDay} className="pb-16">
      {/* Sticky: the days and the filter stay in reach on a long day. */}
      <div className="sticky top-0 z-10 bg-background px-5 md:px-8">
        {days.length > 1 && (
          <TabsList aria-label="Day">
            {days.map((day) => (
              <TabsTrigger key={day.dayKey} value={day.dayKey}>
                {day.tabLabel}
              </TabsTrigger>
            ))}
          </TabsList>
        )}
        <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b text-sm">
          <Checkbox checked={mineOnly} onCheckedChange={(next) => setMineOnly(next === true)} />
          Show my sessions only
        </label>
      </div>

      <TabsContent value={activeKey} className="mt-0 px-5 md:px-8">
        {/* A new day fades in. The key restarts the fade. */}
        <div key={activeKey} className="content-in">
        <h2 className="sr-only">{activeDay.dayLabel}</h2>
        {blocks.length === 0 ? (
          <StateMessage
            title="You have no sessions on this day"
            action={{ label: 'Show all sessions', onClick: () => setMineOnly(false) }}
            className="mt-5"
          >
            Sessions that you sign up for show here.
          </StateMessage>
        ) : (
          blocks.map((block) => (
            <div
              key={`${activeDay.dayKey}-${block.startMs}-${block.endMs}`}
              id={blockDomId(block)}
              // Clears the sticky days and filter when jumped to.
              className="scroll-mt-28"
            >
              <p className="pb-1 pt-[18px] text-sm font-semibold tabular-nums">
                {block.startLabel} to {block.endLabel}
              </p>
              <div data-rise className="divide-y border-b">
                {block.sessions.map((session) => (
                  <SessionCard
                    key={session.id}
                    session={session}
                    signedUp={props.mySignupSessionIds.has(session.id)}
                    checkedIn={props.myCheckInSessionIds.has(session.id)}
                    feedback={props.myFeedback[session.id]}
                    seatCount={props.signupCounts[session.id] ?? 0}
                    now={props.now}
                    onSelect={() => props.onSelectSession(session.id)}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
      </TabsContent>
    </Tabs>
  )
}

// ---------- helpers ----------

function dayKeyFormatter(timezone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

function blockDomId(block: TimeBlock) {
  return `schedule-block-${block.startMs}-${block.endMs}`
}

/**
 * The block to land on when the page opens: the first one that hasn't ended.
 * Null before the conference starts (the top is already right) and after it
 * ends (nothing is current).
 */
export function currentBlockKey(days: DayGroup[], nowMs: number): string | null {
  const blocks = days.flatMap((d) => d.blocks)
  if (blocks.length === 0 || nowMs < blocks[0].startMs) return null
  const current = blocks.find((b) => b.endMs > nowMs)
  return current ? blockDomId(current) : null
}

export function groupSessions(sessions: Session[], timezone: string): DayGroup[] {
  // Bucket by day-key (YYYY-MM-DD in conference timezone), then by (start, end) tuple.
  const dayMap = new Map<string, Map<string, TimeBlock>>()

  const dayKeyFmt = dayKeyFormatter(timezone)
  const dayLabelFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  const tabWeekdayFmt = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short' })
  const tabDayFmt = new Intl.DateTimeFormat('en-US', { timeZone: timezone, day: 'numeric' })
  const timeFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: 'numeric',
    minute: '2-digit',
  })

  for (const s of sessions) {
    const start = new Date(s.start_at)
    const end = new Date(s.end_at)
    const dayKey = dayKeyFmt.format(start)

    if (!dayMap.has(dayKey)) dayMap.set(dayKey, new Map())
    const blockMap = dayMap.get(dayKey)!

    const blockKey = `${start.getTime()}-${end.getTime()}`
    if (!blockMap.has(blockKey)) {
      blockMap.set(blockKey, {
        startLabel: timeFmt.format(start),
        endLabel: timeFmt.format(end),
        startMs: start.getTime(),
        endMs: end.getTime(),
        sessions: [],
      })
    }
    blockMap.get(blockKey)!.sessions.push(s)
  }

  // Sort: days ascending, blocks ascending by startMs.
  const days: DayGroup[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dayKey, blockMap]) => {
      const firstBlock = Array.from(blockMap.values())[0]
      const labelDate = new Date(firstBlock.startMs)
      return {
        dayKey,
        dayLabel: dayLabelFmt.format(labelDate),
        tabLabel: `${tabWeekdayFmt.format(labelDate)} ${tabDayFmt.format(labelDate)}`,
        blocks: Array.from(blockMap.values()).sort((a, b) => a.startMs - b.startMs),
      }
    })

  return days
}
