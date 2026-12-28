import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SessionSheet } from './SessionSheet'
import type { Session } from '../types'

// useIsMobile reads window.matchMedia; jsdom lacks it. Minimal shim (desktop).
beforeAll(() => {
  if (!window.matchMedia) {
    window.matchMedia = (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })
  }
})

// Session runs 14:00–15:00 UTC; grace tail closes at 16:00 UTC.
const session: Session = {
  id: 's1',
  conference_id: 'c1',
  start_at: '2025-06-27T14:00:00Z',
  end_at: '2025-06-27T15:00:00Z',
  title: 'Keynote',
  description: null,
  speaker: null,
  room: null,
  is_break: false,
  capacity: null,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
}

const baseProps = {
  open: true,
  session,
  timezone: 'UTC',
  signedUp: true,
  checkedIn: false,
  feedback: null,
  seatCount: 0,
  checkInError: null,
  pending: false,
  onClose: vi.fn(),
  onSignup: vi.fn().mockResolvedValue(undefined),
  onCancel: vi.fn().mockResolvedValue(undefined),
  onCheckIn: vi.fn().mockResolvedValue(undefined),
  onSubmitFeedback: vi.fn().mockResolvedValue(undefined),
}

describe('SessionSheet check-in sticky latch', () => {
  it('keeps a half-typed check-in code when now ticks past the grace window', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <SessionSheet {...baseProps} now={new Date('2025-06-27T15:07:00Z')} />,
    )

    const input = screen.getByPlaceholderText('Enter code')
    await user.type(input, 'ABCD')
    expect(input).toHaveValue('ABCD')

    // A background `now` tick advances past end+60min while the user is mid-entry.
    rerender(<SessionSheet {...baseProps} now={new Date('2025-06-27T16:20:00Z')} />)

    // The form (and the typed code) survive; the "missed check-in" notice does
    // not preempt it.
    expect(screen.getByPlaceholderText('Enter code')).toHaveValue('ABCD')
    expect(screen.queryByText(/did not check in/i)).not.toBeInTheDocument()
  })

  it('shows the missed notice when the sheet is first opened after the window closed', () => {
    render(<SessionSheet {...baseProps} now={new Date('2025-06-27T16:20:00Z')} />)
    expect(screen.getByText(/did not check in/i)).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Enter code')).not.toBeInTheDocument()
  })

  it('resets the latch when the same session is closed and reopened later', () => {
    const { rerender } = render(
      <SessionSheet {...baseProps} now={new Date('2025-06-27T15:07:00Z')} />,
    )
    expect(screen.getByPlaceholderText('Enter code')).toBeInTheDocument()

    // The parent keeps passing the session while the sheet animates closed.
    rerender(<SessionSheet {...baseProps} open={false} now={new Date('2025-06-27T15:07:00Z')} />)
    rerender(<SessionSheet {...baseProps} open now={new Date('2025-06-27T16:20:00Z')} />)

    expect(screen.getByText(/did not check in/i)).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Enter code')).not.toBeInTheDocument()
  })

  it('renders nothing before any session has been opened', () => {
    const { container } = render(
      <SessionSheet {...baseProps} open={false} session={null} now={new Date('2025-06-27T15:07:00Z')} />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})

describe('SessionSheet RSVP during the grace tail', () => {
  it('not signed up, grace tail → still offers "Sign up", not "Session has ended"', () => {
    render(
      <SessionSheet
        {...baseProps}
        signedUp={false}
        now={new Date('2025-06-27T15:07:00Z')}
      />,
    )
    expect(screen.getByRole('button', { name: 'Sign me up' })).toBeEnabled()
    expect(screen.queryByText('Sign-up is closed for this session.')).not.toBeInTheDocument()
  })

  it('not signed up, past grace → disabled "Session has ended"', () => {
    render(
      <SessionSheet
        {...baseProps}
        signedUp={false}
        now={new Date('2025-06-27T16:20:00Z')}
      />,
    )
    expect(screen.getByText('Sign-up is closed for this session.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign me up' })).not.toBeInTheDocument()
  })

  it('not signed up + full, grace tail → "Session full", never "Sign up"', () => {
    render(
      <SessionSheet
        {...baseProps}
        session={{ ...session, capacity: 1 }}
        seatCount={1}
        signedUp={false}
        now={new Date('2025-06-27T15:07:00Z')}
      />,
    )
    expect(screen.getByText('Full. All seats are taken.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign me up' })).not.toBeInTheDocument()
  })

  it('status pill reads "Ended, check-in open" during the grace tail, "Ended" after it', () => {
    const { rerender } = render(
      <SessionSheet {...baseProps} signedUp={false} now={new Date('2025-06-27T15:07:00Z')} />,
    )
    expect(screen.getByText('Ended, check-in open')).toBeInTheDocument()
    rerender(
      <SessionSheet {...baseProps} signedUp={false} now={new Date('2025-06-27T16:20:00Z')} />,
    )
    expect(screen.getByText('Ended')).toBeInTheDocument()
    expect(screen.queryByText('Ended, check-in open')).not.toBeInTheDocument()
  })
})

describe('SessionSheet Remove RSVP window (mirrors sign-up)', () => {
  it('signed up, not checked in, grace tail → offers "Leave this session"', () => {
    render(<SessionSheet {...baseProps} now={new Date('2025-06-27T15:07:00Z')} />)
    expect(screen.getByRole('button', { name: 'Leave this session' })).toBeEnabled()
  })

  it('signed up, session in progress → no "Leave this session"', () => {
    render(<SessionSheet {...baseProps} now={new Date('2025-06-27T14:30:00Z')} />)
    expect(screen.queryByRole('button', { name: 'Leave this session' })).not.toBeInTheDocument()
  })

  it('checked in during the grace tail → no "Leave this session" (feedback owns the sheet)', () => {
    render(
      <SessionSheet {...baseProps} checkedIn now={new Date('2025-06-27T15:07:00Z')} />,
    )
    expect(screen.queryByRole('button', { name: 'Leave this session' })).not.toBeInTheDocument()
  })

  it('signed up, past grace → no "Leave this session"', () => {
    render(<SessionSheet {...baseProps} now={new Date('2025-06-27T16:20:00Z')} />)
    expect(screen.queryByRole('button', { name: 'Leave this session' })).not.toBeInTheDocument()
  })
})

describe('SessionSheet result and leave', () => {
  const upcoming = new Date('2025-06-27T10:00:00Z')

  it('shows the result in place of the session, with one way back', async () => {
    const onClose = vi.fn()
    render(
      <SessionSheet
        {...baseProps}
        onClose={onClose}
        now={upcoming}
        outcome={{ title: "You're in", text: 'Check in with the code when the session starts.' }}
      />,
    )
    expect(screen.getByRole('heading', { name: "You're in" })).toBeInTheDocument()
    expect(screen.queryByText('Keynote')).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Back to the schedule' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('shows why a sign-up did not work, and offers "Try again"', () => {
    render(<SessionSheet {...baseProps} signedUp={false} now={upcoming} signupError="The session is full." />)
    expect(screen.getByRole('alert')).toHaveTextContent('The session is full.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
  })

  it('leaves at once when the session has no seat limit', async () => {
    const onCancel = vi.fn().mockResolvedValue(undefined)
    render(<SessionSheet {...baseProps} onCancel={onCancel} now={upcoming} />)
    expect(screen.getByText("You're in")).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Leave this session' }))
    expect(onCancel).toHaveBeenCalledWith('s1')
  })

  it('asks first when seats are limited', async () => {
    const onCancel = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(
      <SessionSheet {...baseProps} session={{ ...session, capacity: 5 }} seatCount={2} onCancel={onCancel} now={upcoming} />,
    )
    await user.click(screen.getByRole('button', { name: 'Leave this session' }))
    expect(onCancel).not.toHaveBeenCalled()
    expect(screen.getByText('Leave this session?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Leave the session' }))
    expect(onCancel).toHaveBeenCalledWith('s1')
  })
})
