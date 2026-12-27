import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect } from 'vitest'
import { DocsContent } from './DocsContent'

const resources = [{ title: 'A long reference document title that must remain readable on a phone', url: 'https://example.com/resource' }]
const categories = [
  { name: 'NNET Situations', docs: [{ title: 'Dealing with Minors', url: 'https://example.com/minors' }] },
  { name: 'Tarbiyah / SC', docs: [{ title: 'SC Lead Onboarding', url: 'https://example.com/sc' }] },
]

describe('Docs', () => {
  it('preserves real destination URLs and safe external-link behavior', async () => {
    const user = userEvent.setup()
    render(<DocsContent resources={resources} categories={categories} />)
    const link = screen.getByRole('link', { name: /A long reference document title/ })
    expect(link).toHaveAttribute('href', resources[0].url)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await user.click(screen.getByRole('button', { name: /NNET Situations/ }))
    expect(screen.getByRole('link', { name: /Dealing with Minors/ })).toHaveAttribute('href', 'https://example.com/minors')
  })

  it('supports keyboard expansion and keeps several categories open', async () => {
    const user = userEvent.setup()
    render(<DocsContent resources={resources} categories={categories} />)
    await user.click(screen.getByRole('button', { name: /NNET Situations/ }))
    const second = screen.getByRole('button', { name: /Tarbiyah/ })
    second.focus()
    await user.keyboard('{Enter}')
    expect(second).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: /SC Lead Onboarding/ })).toBeVisible()
    expect(screen.getByRole('link', { name: /Dealing with Minors/ })).toBeVisible()
    await user.keyboard('{Enter}')
    expect(second).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: /SC Lead Onboarding/ })).not.toBeInTheDocument()
  })

  it('searches all titles, shows the group, and hides the lists', async () => {
    const user = userEvent.setup()
    render(<DocsContent resources={resources} categories={categories} />)
    await user.type(screen.getByRole('searchbox', { name: 'Search document titles' }), 'lead sc')
    const hit = screen.getByRole('link', { name: /SC Lead Onboarding/ })
    expect(hit).toHaveAttribute('href', 'https://example.com/sc')
    expect(hit).toHaveTextContent('Tarbiyah / SC')
    expect(screen.getByRole('status')).toHaveTextContent('1 document')
    expect(screen.queryByRole('link', { name: /Dealing with Minors/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /NNET Situations/ })).not.toBeInTheDocument()
  })

  it('says that the search looks at titles only when nothing matches, and can clear', async () => {
    const user = userEvent.setup()
    render(<DocsContent resources={resources} categories={categories} />)
    await user.type(screen.getByRole('searchbox'), 'zzz')
    expect(screen.getByText('No document has this in its title')).toBeInTheDocument()
    expect(screen.getByText(/titles only/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(screen.getByRole('button', { name: /NNET Situations/ })).toBeInTheDocument()
  })

  it('reads the number of documents in a group to screen readers', () => {
    render(<DocsContent resources={resources} categories={categories} />)
    expect(screen.getByRole('button', { name: /NNET Situations\s*,\s*1\s*document/ })).toBeInTheDocument()
  })
})
