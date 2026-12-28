import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { NoAccessState, OfflineState, SessionEndedDialog } from './screen-states'

describe('whole-screen states', () => {
  it('offline: says so, and tries again', async () => {
    const onRetry = vi.fn()
    render(<OfflineState onRetry={onRetry} />)
    expect(screen.getByRole('heading', { name: 'You are offline' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('session ended: asks over the page, and signs in again', async () => {
    const onSignIn = vi.fn()
    const onOpenChange = vi.fn()
    render(<SessionEndedDialog open onOpenChange={onOpenChange} onSignIn={onSignIn} />)
    expect(screen.getByRole('dialog', { name: 'Your session ended' })).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(onSignIn).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Stay on this page' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('no access: says so, and links to Home', () => {
    render(<NoAccessState />)
    expect(screen.getByRole('heading', { name: 'You do not have access to this page' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/home')
  })

  it('has one action each', () => {
    render(<OfflineState onRetry={vi.fn()} />)
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })
})
