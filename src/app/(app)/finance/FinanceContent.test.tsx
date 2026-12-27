import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { FINANCE_DEPARTMENT, FINANCE_SECTIONS } from '@/data/finance'

import { FinanceContent } from './FinanceContent'

vi.mock('@/components/finance/JotformEmbed', () => ({
  JotformEmbed: ({ title }: { title: string }) => <div data-testid="form">{title}</div>,
}))

describe('Finance', () => {
  it('shows the request form in the page, not inside a closed group', () => {
    render(<FinanceContent />)
    expect(screen.getByTestId('form')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Finance Requests Form/ })).toBeNull()
  })

  it('names the CFO and the National Shura Rep', () => {
    render(<FinanceContent />)
    expect(screen.getByText(FINANCE_DEPARTMENT.cfo)).toBeInTheDocument()
    expect(screen.getByText(FINANCE_DEPARTMENT.nationalShuraRep)).toBeInTheDocument()
  })

  it('shows each link of each section, and opens it in a new tab', () => {
    render(<FinanceContent />)
    for (const section of FINANCE_SECTIONS) {
      expect(screen.getByRole('heading', { name: section.name })).toBeInTheDocument()
      for (const item of section.items) {
        const link = screen.getByRole('link', { name: new RegExp(item.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })
        expect(link).toHaveAttribute('href', item.url)
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      }
    }
  })

  it('has a jump link to each section below the form', () => {
    render(<FinanceContent />)
    const nav = screen.getByRole('navigation', { name: 'On this page' })
    for (const section of FINANCE_SECTIONS) {
      expect(within(nav).getByRole('link', { name: section.name })).toHaveAttribute('href', `#${section.id}`)
      expect(document.getElementById(section.id)).not.toBeNull()
    }
  })
})
