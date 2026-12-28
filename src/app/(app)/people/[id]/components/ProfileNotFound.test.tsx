import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

import { ProfileNotFound } from './ProfileNotFound'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

describe('ProfileNotFound', () => {
  it('shows a "Not Found" header rather than a bare "Error"', () => {
    render(<ProfileNotFound />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Profile not found')
    expect(screen.queryByText('Error')).not.toBeInTheDocument()
  })

  it('shows a failed load as an error with a way to try again', () => {
    const onRetry = vi.fn()
    render(<ProfileNotFound error="We could not load this profile." onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('This profile did not load')
    expect(screen.queryByText('No profile at this address')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })
})
