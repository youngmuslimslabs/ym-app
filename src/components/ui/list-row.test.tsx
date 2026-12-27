import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ListRow, RowList } from './list-row'

describe('ListRow', () => {
  it('is a link inside the app when href is a path', () => {
    render(<RowList><ListRow title="Aisha Khan" detail="Cinco Ranch" href="/people/1" /></RowList>)
    const link = screen.getByRole('link', { name: /Aisha Khan/ })
    expect(link).toHaveAttribute('href', '/people/1')
    expect(link).not.toHaveAttribute('target')
  })

  it('opens an outside address in a new tab and says so to screen readers', () => {
    render(<RowList><ListRow title="Halaqa guide" href="https://docs.google.com/x" /></RowList>)
    const link = screen.getByRole('link', { name: /Halaqa guide/ })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveTextContent('(opens in a new tab)')
  })

  it('is a button when it has onClick', () => {
    const onClick = vi.fn()
    render(<RowList><ListRow title="Roles" onClick={onClick} /></RowList>)
    fireEvent.click(screen.getByRole('button', { name: 'Roles' }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('is plain text with neither, and shows the trailing content', () => {
    render(<RowList><ListRow title="Phone" trailing="(713) 555 0142" /></RowList>)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('(713) 555 0142')).toBeInTheDocument()
  })

  it('renders each row as a list item', () => {
    render(<RowList><ListRow title="One" /><ListRow title="Two" /></RowList>)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('opens a file of the app in a new tab when newTab is set', () => {
    render(<RowList><ListRow title="Spending policy" href="/policy.pdf" newTab /></RowList>)
    const link = screen.getByRole('link', { name: /Spending policy/ })
    expect(link).toHaveAttribute('href', '/policy.pdf')
    expect(link).toHaveAttribute('target', '_blank')
  })
})
