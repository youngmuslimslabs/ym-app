import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { DaySchedule, currentBlockKey, groupSessions } from './DaySchedule'
import type { Session } from '../types'

const TZ = 'America/Chicago'

// Friday and Saturday sessions (Chicago is UTC-5 in June).
const at = (id: string, title: string, start: string, end: string): Session => ({
  id,
  conference_id: 'c1',
  start_at: start,
  end_at: end,
  title,
  description: null,
  speaker: null,
  room: null,
  is_break: false,
  capacity: null,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
})
const SESSIONS = [
  at('f1', 'Friday Opening', '2025-06-27T14:00:00Z', '2025-06-27T15:00:00Z'),
  at('f2', 'Friday Night', '2025-06-28T00:00:00Z', '2025-06-28T01:00:00Z'),
  at('s1', 'Saturday Morning', '2025-06-28T14:00:00Z', '2025-06-28T15:00:00Z'),
  at('s2', 'Saturday Afternoon', '2025-06-28T19:00:00Z', '2025-06-28T20:00:00Z'),
]
// Saturday 11:30 AM Chicago: Friday is over, Saturday Morning has ended,
// Saturday Afternoon is next.
const SAT_MIDDAY = new Date('2025-06-28T16:30:00Z')

const renderSchedule = (now: Date, mine: string[] = []) =>
  render(
    <DaySchedule
      sessions={SESSIONS}
      signupCounts={{}}
      mySignupSessionIds={new Set(mine)}
      myCheckInSessionIds={new Set()}
      myFeedback={{}}
      timezone={TZ}
      now={now}
      onSelectSession={vi.fn()}
    />,
  )

describe('DaySchedule day tabs (the schedule moves with time, #68)', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('opens the first day that is not over, and a tap on a tab shows that day', async () => {
    const user = userEvent.setup()
    renderSchedule(SAT_MIDDAY)
    expect(screen.queryByText('Friday Opening')).not.toBeInTheDocument()
    expect(screen.getByText('Saturday Afternoon')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Saturday, June 28' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Saturday, June 28' })).toHaveTextContent('Sat 28')

    await user.click(screen.getByRole('tab', { name: 'Friday, June 27' }))
    expect(screen.getByText('Friday Opening')).toBeInTheDocument()
    expect(screen.queryByText('Saturday Afternoon')).not.toBeInTheDocument()
  })

  it("keeps a day open while its last session's check-in grace window is still open", () => {
    // Saturday's last session ends 20:00Z; 30 minutes later check-in is still open.
    renderSchedule(new Date('2025-06-28T20:30:00Z'))
    expect(screen.getByText('Saturday Afternoon')).toBeInTheDocument()
  })

  it('opens the first day after the conference', () => {
    renderSchedule(new Date('2025-07-01T12:00:00Z'))
    expect(screen.getByText('Friday Opening')).toBeInTheDocument()
  })

  it('opens the first day before the conference', () => {
    renderSchedule(new Date('2025-06-20T12:00:00Z'))
    expect(screen.getByText('Friday Opening')).toBeInTheDocument()
  })

  it('has no tabs for a conference of one day', () => {
    render(
      <DaySchedule
        sessions={SESSIONS.slice(0, 1)}
        signupCounts={{}}
        mySignupSessionIds={new Set()}
        myCheckInSessionIds={new Set()}
        myFeedback={{}}
        timezone={TZ}
        now={SAT_MIDDAY}
        onSelectSession={vi.fn()}
      />,
    )
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.getByText('Friday Opening')).toBeInTheDocument()
  })

  it('jumps to the block that is on now or next', () => {
    renderSchedule(SAT_MIDDAY)
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1)
  })
})

describe('DaySchedule "Show my sessions only"', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('shows only the sessions of the member, from sign-up data', async () => {
    const user = userEvent.setup()
    renderSchedule(SAT_MIDDAY, ['s2'])
    await user.click(screen.getByRole('checkbox', { name: 'Show my sessions only' }))
    expect(screen.getByText('Saturday Afternoon')).toBeInTheDocument()
    expect(screen.queryByText('Saturday Morning')).not.toBeInTheDocument()
  })

  it('says so when the member has no session on the day, with a way back', async () => {
    const user = userEvent.setup()
    renderSchedule(SAT_MIDDAY)
    await user.click(screen.getByRole('checkbox', { name: 'Show my sessions only' }))
    expect(screen.getByText('You have no sessions on this day')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show all sessions' }))
    expect(screen.getByText('Saturday Afternoon')).toBeInTheDocument()
  })
})

describe('currentBlockKey', () => {
  const days = groupSessions(SESSIONS, TZ)

  it('is the first block that has not ended', () => {
    expect(currentBlockKey(days, SAT_MIDDAY.getTime())).toBe(
      `schedule-block-${Date.parse('2025-06-28T19:00:00Z')}-${Date.parse('2025-06-28T20:00:00Z')}`,
    )
  })

  it('is the live block while a session is on', () => {
    expect(currentBlockKey(days, Date.parse('2025-06-28T14:30:00Z'))).toBe(
      `schedule-block-${Date.parse('2025-06-28T14:00:00Z')}-${Date.parse('2025-06-28T15:00:00Z')}`,
    )
  })

  it('is null before the conference starts and after it ends', () => {
    expect(currentBlockKey(days, Date.parse('2025-06-20T12:00:00Z'))).toBeNull()
    expect(currentBlockKey(days, Date.parse('2025-07-01T12:00:00Z'))).toBeNull()
  })
})
