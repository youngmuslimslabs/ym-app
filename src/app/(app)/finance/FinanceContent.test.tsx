import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { FINANCE_SECTIONS } from '@/data/finance'

import { FinanceContent } from './FinanceContent'

vi.mock('@/components/finance/JotformEmbed', () => ({
  JotformEmbed: ({ title }: { title: string }) => <div data-testid="form">{title}</div>,
}))

describe('Finance', () => {
  it('opens the fundraising campaign as a same-site page', () => {
    render(<FinanceContent />)
    const link = screen.getByRole('link', { name: /Fundraising/ })
    expect(link).toHaveAttribute('href', '/fundraising/')
    expect(link).not.toHaveAttribute('target')
  })

  it('starts with the request form closed and not loaded', () => {
    render(<FinanceContent />)
    const toggle = screen.getByRole('button', { name: /Make a request/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('form')).toBeNull()
  })

  it('opens the form in the page with one tap, and keeps it loaded when closed again', async () => {
    const user = userEvent.setup()
    render(<FinanceContent />)
    const toggle = screen.getByRole('button', { name: /Make a request/ })
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('form')).toBeVisible()
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    // Still in the page, so a form that is partly filled in is not lost.
    expect(screen.getByTestId('form')).not.toBeVisible()
  })

  it('does not show the CFO lines or a list of jump links', () => {
    render(<FinanceContent />)
    expect(screen.queryByText('CFO:')).toBeNull()
    expect(screen.queryByText('National Shura Rep:')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('shows each link of each section, and opens it in a new tab', () => {
    render(<FinanceContent />)
    for (const section of FINANCE_SECTIONS) {
      // The other forms show under "Requests", with the request form.
      const heading = section.id === 'additional-forms' ? 'Requests' : section.name
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
      for (const item of section.items) {
        const link = screen.getByRole('link', { name: new RegExp(item.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })
        expect(link).toHaveAttribute('href', item.url)
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      }
    }
  })

  it('puts the request form and the other forms in one group', () => {
    render(<FinanceContent />)
    expect(screen.queryByRole('heading', { name: 'Additional Forms' })).toBeNull()
    const group = screen.getByRole('heading', { name: 'Requests' }).closest('section') as HTMLElement
    expect(within(group).getByRole('button', { name: /Make a request/ })).toBeInTheDocument()
    expect(within(group).getByRole('link', { name: /View my finance submissions/ })).toBeInTheDocument()
  })
})
