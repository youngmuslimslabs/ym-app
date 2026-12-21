import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SessionSheet } from './SessionSheet'
import type { Session } from '../types'

// Controls which side the sheet should open from (#57: bottom on phones).
let mobile = false
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => mobile }))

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

const props = {
  open: true,
  session,
  timezone: 'UTC',
  signedUp: false,
  checkedIn: false,
  feedback: null,
  seatCount: 0,
  checkInError: null,
  pending: false,
  now: new Date('2025-06-27T13:00:00Z'),
  onClose: vi.fn(),
  onSignup: vi.fn().mockResolvedValue(undefined),
  onCancel: vi.fn().mockResolvedValue(undefined),
  onCheckIn: vi.fn().mockResolvedValue(undefined),
  onSubmitFeedback: vi.fn().mockResolvedValue(undefined),
}

describe('SessionSheet side', () => {
  beforeEach(() => {
    mobile = false
  })

  it('slides up from the bottom on phones', () => {
    mobile = true
    render(<SessionSheet {...props} />)
    expect(screen.getByRole('dialog').className).toContain('slide-in-from-bottom')
  })

  it('slides in from the right on larger screens', () => {
    render(<SessionSheet {...props} />)
    expect(screen.getByRole('dialog').className).toContain('slide-in-from-right')
  })
})
