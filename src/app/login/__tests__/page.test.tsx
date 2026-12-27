import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Stub the form so we can fire the callbacks the page wires up.
vi.mock('@/components/auth/YMLoginForm', () => ({
  YMLoginForm: ({
    onSuccess,
    onError,
    error,
    notice,
  }: {
    onSuccess: (destination: string) => void
    onError: (error: string) => void
    error: string | null
    notice?: string | null
  }) => (
    <>
      <button onClick={() => onSuccess('/people/')}>trigger-success</button>
      <button onClick={() => onError('Invalid token')}>trigger-error</button>
      {error && <p role="alert">{error}</p>}
      {notice && <p data-testid="notice">{notice}</p>}
    </>
  ),
}))

import LoginPage from '../page'

const replace = vi.fn()
const realLocation = window.location

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...realLocation, replace },
    })
  })
  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
    vi.restoreAllMocks()
  })

  it('shows the form immediately, with no client auth check to wait on', () => {
    render(<LoginPage />)
    expect(screen.getByText('trigger-success')).toBeInTheDocument()
  })

  it('does a full page load to the destination once signed in, replacing /login in history', () => {
    render(<LoginPage />)
    fireEvent.click(screen.getByText('trigger-success'))
    expect(replace).toHaveBeenCalledWith('/people/')
  })

  it('shows a friendly error when sign-in fails', () => {
    render(<LoginPage />)
    fireEvent.click(screen.getByText('trigger-error'))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })

  it('says that the session ended when middleware sends the member here for that reason', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...realLocation, replace, search: '?error=session_expired' },
    })
    render(<LoginPage />)
    expect(screen.getByTestId('notice')).toHaveTextContent('Your session ended.')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('explains a Google account that is not a member account', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...realLocation, replace, search: '?error=invalid_domain' },
    })
    render(<LoginPage />)
    expect(screen.getByRole('alert')).toHaveTextContent(/not a member account/)
  })

  it('shows no notice and no error on a plain visit', () => {
    render(<LoginPage />)
    expect(screen.queryByTestId('notice')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
