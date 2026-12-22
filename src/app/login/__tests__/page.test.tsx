import { render, screen, act, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const { mockAssign, mockGetSession, mockGetUser, mockCheckOnboarding } = vi.hoisted(() => ({
  mockAssign: vi.fn(),
  mockGetSession: vi.fn(),
  mockGetUser: vi.fn(),
  mockCheckOnboarding: vi.fn(),
}))

// No authenticated user on mount, so the "already logged in" redirect effect
// stays dormant and we exercise only the post-sign-in success path.
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, loading: false, signOut: vi.fn() }),
}))

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { getSession: mockGetSession, getUser: mockGetUser } }),
}))

vi.mock('@/lib/supabase/onboarding', () => ({
  checkOnboardingComplete: mockCheckOnboarding,
}))

// Stub the form so we can fire the onSuccess callback the page wires up.
vi.mock('@/components/auth/YMLoginForm', () => ({
  YMLoginForm: ({ onSuccess }: { onSuccess: () => void }) => (
    <button onClick={() => onSuccess()}>trigger-success</button>
  ),
}))

import LoginPage from '../page'

// The page navigates with a full page load (window.location.assign). jsdom's
// location is not spy-able, so swap in a stand-in that still reads the real ?next=.
const realLocation = window.location
beforeEach(() => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { get search() { return realLocation.search }, assign: mockAssign },
  })
})
afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
})

describe('LoginPage redirect after Google sign-in', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'user-123' } } } })
    mockCheckOnboarding.mockResolvedValue(true)
  })

  it('uses getSession (local read) and never getUser (network round-trip) on success', async () => {
    render(<LoginPage />)
    await act(async () => {
      fireEvent.click(screen.getByText('trigger-success'))
    })

    await waitFor(() => expect(mockAssign).toHaveBeenCalled())
    // The lag fix: read the session locally instead of re-validating via the
    // Auth server. getUser must not be on the critical path to navigation.
    expect(mockGetSession).toHaveBeenCalledOnce()
    expect(mockGetUser).not.toHaveBeenCalled()
    expect(mockAssign).toHaveBeenCalledWith('/home/')
  })

  it('routes an unonboarded user to onboarding', async () => {
    mockCheckOnboarding.mockResolvedValue(false)
    render(<LoginPage />)
    await act(async () => {
      fireEvent.click(screen.getByText('trigger-success'))
    })

    await waitFor(() => expect(mockAssign).toHaveBeenCalledWith('/onboarding/?step=1'))
  })

  describe('with ?next= from a middleware redirect', () => {
    afterEach(() => window.history.replaceState(null, '', '/'))

    it('returns an onboarded member to the page they were headed to', async () => {
      window.history.replaceState(null, '', '/login/?next=%2Fpeople%2F%3Fq%3Dzaid')
      render(<LoginPage />)
      await act(async () => {
        fireEvent.click(screen.getByText('trigger-success'))
      })
      await waitFor(() => expect(mockAssign).toHaveBeenCalledWith('/people/?q=zaid'))
    })

    it('ignores an off-site next and goes Home', async () => {
      window.history.replaceState(null, '', '/login/?next=https%3A%2F%2Fevil.example')
      render(<LoginPage />)
      await act(async () => {
        fireEvent.click(screen.getByText('trigger-success'))
      })
      await waitFor(() => expect(mockAssign).toHaveBeenCalledWith('/home/'))
    })

    it('still sends an unonboarded member to onboarding first', async () => {
      mockCheckOnboarding.mockResolvedValue(false)
      window.history.replaceState(null, '', '/login/?next=%2Fpeople%2F')
      render(<LoginPage />)
      await act(async () => {
        fireEvent.click(screen.getByText('trigger-success'))
      })
      await waitFor(() => expect(mockAssign).toHaveBeenCalledWith('/onboarding/?step=1'))
    })
  })
})
