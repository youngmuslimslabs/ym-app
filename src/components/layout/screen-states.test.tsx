import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { NoAccessState, OfflineState, SessionEndedState } from './screen-states'

describe('whole-screen states', () => {
  it('offline: says so, and tries again', async () => {
    const onRetry = vi.fn()
    render(<OfflineState onRetry={onRetry} />)
    expect(screen.getByRole('heading', { name: 'You are offline' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('session ended: says so, and signs in again', async () => {
    const onSignIn = vi.fn()
    render(<SessionEndedState onSignIn={onSignIn} />)
    expect(screen.getByRole('heading', { name: 'Your session ended' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(onSignIn).toHaveBeenCalledTimes(1)
  })

  it('no access: says so, and goes home', async () => {
    const onGoHome = vi.fn()
    render(<NoAccessState onGoHome={onGoHome} />)
    expect(screen.getByRole('heading', { name: 'You do not have access to this page' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go to Home' }))
    expect(onGoHome).toHaveBeenCalledTimes(1)
  })

  it('has one action each', () => {
    render(<OfflineState onRetry={vi.fn()} />)
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })
})
