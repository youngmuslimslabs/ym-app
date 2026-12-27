import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

import { MemberAvatar, getInitials } from './member-avatar'

describe('getInitials', () => {
  it('takes the first and last word', () => {
    expect(getInitials('Mohamed Abdul Rahman')).toBe('MR')
  })

  it('uses one letter for a single name', () => {
    expect(getInitials('omar')).toBe('O')
  })

  it('falls back to ? for an empty name', () => {
    expect(getInitials('   ')).toBe('?')
  })
})

describe('MemberAvatar', () => {
  it('is one image named after the member', () => {
    render(<MemberAvatar name="Fatima Ali" />)
    expect(screen.getByRole('img', { name: 'Fatima Ali' })).toHaveTextContent('FA')
  })

  it('stays out of the accessibility tree when decorative', () => {
    const { container } = render(<MemberAvatar name="Fatima Ali" decorative />)
    expect(screen.queryByRole('img', { name: 'Fatima Ali' })).not.toBeInTheDocument()
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('drops a photo that fails to load, leaving the initials', () => {
    const { container } = render(
      <MemberAvatar name="Fatima Ali" src="https://example.com/expired.jpg" />,
    )
    const photo = container.querySelector('img')
    expect(photo).toBeInTheDocument()
    fireEvent.error(photo!)
    expect(container.querySelector('img')).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Fatima Ali' })).toHaveTextContent('FA')
  })

  it('shows the photo again when the member changes after a failed photo', () => {
    const { container, rerender } = render(
      <MemberAvatar name="Fatima Ali" src="https://example.com/expired.jpg" />,
    )
    fireEvent.error(container.querySelector('img')!)
    rerender(<MemberAvatar name="Yusuf Khan" src="https://example.com/valid.jpg" />)
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://example.com/valid.jpg')
  })

  it('has no accessible name to announce when the member has no name', () => {
    const { container } = render(<MemberAvatar name=" " />)
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
    expect(container.firstChild).not.toHaveAttribute('role')
  })
})
