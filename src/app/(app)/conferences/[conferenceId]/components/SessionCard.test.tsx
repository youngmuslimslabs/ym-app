import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SessionCard } from './SessionCard'
import type { Session } from '../types'

// Session runs 14:00–15:00 UTC; grace tail closes at 16:00 UTC.
const session: Session = {
  id: 's1',
  conference_id: 'c1',
  start_at: '2025-06-27T14:00:00Z',
  end_at: '2025-06-27T15:00:00Z',
  title: 'Opening Keynote',
  description: null,
  speaker: 'Speaker',
  room: 'Main Hall',
  is_break: false,
  capacity: null,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
}

const renderCard = (over: Partial<Parameters<typeof SessionCard>[0]>) =>
  render(
    <SessionCard
      session={session}
      signedUp
      checkedIn={false}
      seatCount={0}
      now={new Date('2025-06-27T15:07:00Z')}
      onSelect={vi.fn()}
      {...over}
    />,
  )

describe('SessionCard label', () => {
  it('during the session, signed up → "Check in"', () => {
    renderCard({ now: new Date('2025-06-27T14:30:00Z') })
    expect(screen.getByText('Check in')).toBeInTheDocument()
  })

  it('during the grace tail → still "Check in", not the missed label', () => {
    renderCard({ now: new Date('2025-06-27T15:07:00Z') })
    expect(screen.getByText('Check in')).toBeInTheDocument()
    expect(screen.queryByText('Missed check-in')).not.toBeInTheDocument()
  })

  it('once the grace window closes → "Missed check-in"', () => {
    renderCard({ now: new Date('2025-06-27T16:30:00Z') })
    expect(screen.getByText('Missed check-in')).toBeInTheDocument()
    expect(screen.queryByText('Check in')).not.toBeInTheDocument()
  })

  it('checked in, session on → "Checked in"', () => {
    renderCard({ checkedIn: true, now: new Date('2025-06-27T14:30:00Z') })
    expect(screen.getByText('Checked in')).toBeInTheDocument()
  })

  it('checked in + ended + no rating → "Rate it"', () => {
    renderCard({ checkedIn: true, now: new Date('2025-06-27T16:30:00Z') })
    expect(screen.getByText('Rate it')).toBeInTheDocument()
  })

  it('shows the rating once it exists', () => {
    renderCard({ checkedIn: true, feedback: { rating: 4, comment: null }, now: new Date('2025-06-27T16:30:00Z') })
    expect(screen.getByText('You rated 4/5')).toBeInTheDocument()
    expect(screen.queryByText('Rate it')).not.toBeInTheDocument()
  })

  it('signed up, before the session → "You\'re in"', () => {
    renderCard({ now: new Date('2025-06-27T10:00:00Z') })
    expect(screen.getByText("You're in")).toBeInTheDocument()
  })

  it('not signed up, before the session → "Sign up"', () => {
    renderCard({ signedUp: false, now: new Date('2025-06-27T10:00:00Z') })
    expect(screen.getByText('Sign up')).toBeInTheDocument()
  })

  it('not signed up, past grace → "Ended"', () => {
    renderCard({ signedUp: false, now: new Date('2025-06-27T16:30:00Z') })
    expect(screen.getByText('Ended')).toBeInTheDocument()
  })

  it('shows the room and the speaker on one line', () => {
    renderCard({})
    expect(screen.getByText('Main Hall, Speaker')).toBeInTheDocument()
  })
})

describe('SessionCard look and tap', () => {
  const card = () => screen.getByRole('button')

  it('has the Jade tint while it wants an action', () => {
    renderCard({ now: new Date('2025-06-27T15:07:00Z') })
    expect(card().className).toContain('bg-success')
  })

  it('has no tint after the rating', () => {
    renderCard({ checkedIn: true, feedback: { rating: 4, comment: null }, now: new Date('2025-06-27T16:30:00Z') })
    expect(card().className).not.toContain('bg-success/10')
    expect(card().className).toContain('text-muted-foreground')
  })

  it('names the session and its state for a screen reader', () => {
    renderCard({ signedUp: false, now: new Date('2025-06-27T15:07:00Z') })
    expect(card()).toHaveAccessibleName('Opening Keynote, Sign up')
  })

  it('a full session shows "Full" and still opens', async () => {
    const onSelect = vi.fn()
    renderCard({
      session: { ...session, capacity: 1 },
      seatCount: 1,
      signedUp: false,
      now: new Date('2025-06-27T10:00:00Z'),
      onSelect,
    })
    expect(screen.getByText('Full')).toBeInTheDocument()
    expect(card()).toBeEnabled()
    await userEvent.setup().click(card())
    expect(onSelect).toHaveBeenCalled()
  })

  it('an ended session still opens', async () => {
    const onSelect = vi.fn()
    renderCard({ signedUp: false, now: new Date('2025-06-27T16:30:00Z'), onSelect })
    await userEvent.setup().click(card())
    expect(onSelect).toHaveBeenCalled()
  })

  it('a break is not a button and says that no sign-up is needed', () => {
    renderCard({ session: { ...session, is_break: true, title: 'Lunch', room: null } })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('No sign-up needed')).toBeInTheDocument()
  })
})
