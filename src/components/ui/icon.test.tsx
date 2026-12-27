import { render, screen } from '@testing-library/react'
import { Search } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { Icon } from './icon'

describe('Icon', () => {
  it('is hidden from screen readers when it has no label', () => {
    const { container } = render(<Icon icon={Search} />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('has a name for screen readers when it has a label', () => {
    render(<Icon icon={Search} label="Search" />)
    expect(screen.getByRole('img', { name: 'Search' })).toBeInTheDocument()
  })

  it.each([
    ['sm', '16'],
    ['md', '20'],
    ['lg', '24'],
  ] as const)('size %s is %spx', (size, px) => {
    const { container } = render(<Icon icon={Search} size={size} />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('width', px)
    expect(svg).toHaveAttribute('height', px)
  })

  it('always uses a 2px stroke', () => {
    const { container } = render(<Icon icon={Search} />)
    expect(container.querySelector('svg')).toHaveAttribute('stroke-width', '2')
  })
})
