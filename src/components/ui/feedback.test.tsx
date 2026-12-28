import { render, screen } from '@testing-library/react'
import { Check, Copy } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { ChangingLabel, SwapIcon } from './feedback'

describe('SwapIcon', () => {
  it('marks the icon at rest as on, then the done icon', () => {
    const { container, rerender } = render(<SwapIcon icon={Copy} doneIcon={Check} done={false} />)
    const icons = () => Array.from(container.querySelectorAll('svg')).map((svg) => svg.getAttribute('data-on'))
    expect(icons()).toEqual(['true', 'false'])
    rerender(<SwapIcon icon={Copy} doneIcon={Check} done />)
    expect(icons()).toEqual(['false', 'true'])
  })

  it('is hidden from a screen reader, because the button text says the result', () => {
    const { container } = render(<SwapIcon icon={Copy} doneIcon={Check} done={false} />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('ChangingLabel', () => {
  it('shows only the current label', () => {
    const { rerender } = render(<ChangingLabel state="idle">Save role</ChangingLabel>)
    expect(screen.getByText('Save role')).toBeInTheDocument()
    rerender(<ChangingLabel state="busy">Saving</ChangingLabel>)
    expect(screen.queryByText('Save role')).not.toBeInTheDocument()
    expect(screen.getByText('Saving')).toHaveClass('label-in')
  })
})
