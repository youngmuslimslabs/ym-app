import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/components/auth/GoogleSignInButton', () => ({ default: () => <button>google</button> }))

import { YMLoginForm } from './YMLoginForm'

const noop = () => {}

describe('YMLoginForm', () => {
  it('shows the help line and both legal links', () => {
    render(<YMLoginForm onSuccess={noop} onError={noop} error={null} />)
    expect(screen.getByText(/Sign in with your youngmuslims.com Google account/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/legal-lol')
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/legal-lol')
  })

  it('puts a notice before the help line', () => {
    render(<YMLoginForm onSuccess={noop} onError={noop} error={null} notice="Your session ended." />)
    expect(screen.getByText(/Your session ended\. Sign in with your/)).toBeInTheDocument()
  })

  it('shows an error as an alert in place of the help line', () => {
    render(<YMLoginForm onSuccess={noop} onError={noop} error="That did not work." />)
    expect(screen.getByRole('alert')).toHaveTextContent('That did not work.')
    expect(screen.queryByText(/Sign in with your youngmuslims.com/)).toBeNull()
  })
})
