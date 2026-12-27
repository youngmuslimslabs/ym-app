import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { StateMessage } from './state-message'

describe('StateMessage', () => {
  it('shows an empty state that is not announced as an alert', () => {
    render(<StateMessage title="No one matches">Change the search, or clear the filters.</StateMessage>)
    expect(screen.getByText('No one matches')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('announces an error, so it never reads the same as an empty state', () => {
    render(<StateMessage kind="error" title="The list did not load" />)
    expect(screen.getByRole('alert')).toHaveTextContent('The list did not load')
  })

  it('runs the action', () => {
    const onClick = vi.fn()
    render(<StateMessage kind="error" title="The list did not load" action={{ label: 'Try again', onClick }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onClick).toHaveBeenCalledOnce()
  })
})
